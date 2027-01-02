import { PGlite } from '@electric-sql/pglite'
import { drizzle } from 'drizzle-orm/pglite'
import { migrate } from 'drizzle-orm/pglite/migrator'
import { join } from 'node:path'
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest'

let testDb: ReturnType<typeof drizzle>
vi.mock('../db', () => ({ getDb: () => testDb }))

const requireAdminMock = vi.fn()
vi.mock('../auth/admin', () => ({
  requireAdmin: (r: Request) => requireAdminMock(r),
}))

import { loadTemplateForWizard, saveTemplateDraft } from './save'

const req = new Request('http://localhost:3000/admin/templates')
let client: PGlite

const definition = (css = '') => ({
  version: 1,
  wrapper: { classes: '', css, compiledCss: 'evil{}', script: '' },
  blocks: [],
})
const payload = (over: Record<string, unknown> = {}) => ({
  name: 'Garden Party',
  description: '',
  definition: definition(),
  ...over,
})

async function row(id: string) {
  const r = await client.query<{
    name: string
    revision: number
    status: string
    definition: { wrapper: { css: string; compiledCss: string } }
  }>('select name, revision, status, definition from template where id = $1', [
    id,
  ])
  return r.rows[0]
}
async function count() {
  return (
    await client.query<{ n: number }>('select count(*)::int n from template')
  ).rows[0].n
}
async function seed(status: string, revision = 0) {
  const r = await client.query<{ id: string }>(
    `insert into template (name, status, revision, created_by) values ('Old', $1, $2, 'ada') returning id`,
    [status, revision],
  )
  return r.rows[0].id
}

beforeAll(async () => {
  client = new PGlite()
  testDb = drizzle(client)
  await migrate(testDb, { migrationsFolder: join(process.cwd(), 'drizzle') })
  await client.query(
    `insert into "user" (id, name, email, email_verified, role) values ('ada', 'Ada', 'ada@example.com', true, 'admin')`,
  )
})
afterAll(async () => {
  await client.close()
})
beforeEach(async () => {
  requireAdminMock.mockReset()
  requireAdminMock.mockResolvedValue({ userId: 'ada' })
  await client.query('delete from template')
})

describe('saveTemplateDraft create', () => {
  it('creates a draft with revision 0 and ignores client compiledCss', async () => {
    const res = await saveTemplateDraft(req, payload())
    expect(res).toMatchObject({ ok: true, revision: 0 })
    if (!res.ok) throw new Error()
    const saved = await row(res.id)
    expect(saved.status).toBe('draft')
    expect(saved.definition.wrapper.compiledCss).toBe('')
  })

  it('sets no-store and noindex headers', async () => {
    const headers = new Map<string, string>()
    await saveTemplateDraft(req, payload(), (n, v) => headers.set(n, v))
    expect(headers.get('Cache-Control')).toBe('no-store')
    expect(headers.get('X-Robots-Tag')).toBe('noindex')
  })
})

describe('saveTemplateDraft update', () => {
  it('returns revision + 1 and two sequential saves with returned tokens succeed', async () => {
    const created = await saveTemplateDraft(req, payload())
    if (!created.ok) throw new Error()
    const a = await saveTemplateDraft(
      req,
      payload({
        id: created.id,
        expectedRevision: created.revision,
        name: 'A',
      }),
    )
    expect(a).toEqual({
      ok: true,
      id: created.id,
      revision: 1,
      checkResult: {},
    })
    const b = await saveTemplateDraft(
      req,
      payload({ id: created.id, expectedRevision: 1, name: 'B' }),
    )
    expect(b).toEqual({
      ok: true,
      id: created.id,
      revision: 2,
      checkResult: {},
    })
    expect((await row(created.id)).name).toBe('B')
  })

  it('updates a rejected Template', async () => {
    const id = await seed('rejected', 3)
    const res = await saveTemplateDraft(
      req,
      payload({ id, expectedRevision: 3 }),
    )
    expect(res).toMatchObject({ ok: true, revision: 4 })
  })

  it('returns conflict for a stale revision and leaves the row unchanged', async () => {
    const id = await seed('draft', 2)
    const res = await saveTemplateDraft(
      req,
      payload({ id, expectedRevision: 1 }),
    )
    expect(res).toEqual({ ok: false, error: 'conflict' })
    const saved = await row(id)
    expect(saved.name).toBe('Old')
    expect(saved.revision).toBe(2)
  })

  it.each(['in_review', 'approved'])(
    'returns not_editable for %s and leaves the row unchanged',
    async (status) => {
      const id = await seed(status, 1)
      const res = await saveTemplateDraft(
        req,
        payload({ id, expectedRevision: 1 }),
      )
      expect(res).toEqual({ ok: false, error: 'not_editable', status })
      expect((await row(id)).name).toBe('Old')
    },
  )

  it('returns not_found for an unknown or malformed id', async () => {
    const unknown = await saveTemplateDraft(
      req,
      payload({
        id: '11111111-1111-4111-8111-111111111111',
        expectedRevision: 0,
      }),
    )
    expect(unknown).toEqual({ ok: false, error: 'not_found' })
    const bad = await saveTemplateDraft(
      req,
      payload({ id: 'nope', expectedRevision: 0 }),
    )
    expect(bad).toEqual({ ok: false, error: 'not_found' })
  })

  it('requires expectedRevision on update', async () => {
    const id = await seed('draft')
    const res = await saveTemplateDraft(req, payload({ id }))
    expect(res).toMatchObject({ ok: false, error: 'validation' })
    expect((await row(id)).revision).toBe(0)
  })
})

describe('saveTemplateDraft guards', () => {
  it.each([401, 403])('rejects %i and writes nothing', async (status) => {
    requireAdminMock.mockRejectedValue(new Response(null, { status }))
    const thrown = (await saveTemplateDraft(req, payload()).catch(
      (e: unknown) => e,
    )) as Response
    expect(thrown.status).toBe(status)
    expect(await count()).toBe(0)
  })

  it('validation errors write nothing (create and update)', async () => {
    const res = await saveTemplateDraft(req, payload({ name: '' }))
    expect(res).toMatchObject({
      ok: false,
      error: 'validation',
      errors: { name: 'Name is required' },
    })
    expect(await count()).toBe(0)
    const id = await seed('draft')
    await saveTemplateDraft(
      req,
      payload({ id, expectedRevision: 0, name: 'x'.repeat(81) }),
    )
    const saved = await row(id)
    expect(saved.name).toBe('Old')
    expect(saved.revision).toBe(0)
  })

  it('treats non-object input as a validation error', async () => {
    expect(await saveTemplateDraft(req, null)).toMatchObject({
      ok: false,
      error: 'validation',
    })
  })
})

describe('loadTemplateForWizard', () => {
  it('returns the Template with its revision and no created_by', async () => {
    const id = await seed('draft', 5)
    const t = await loadTemplateForWizard(req, id)
    expect(t?.revision).toBe(5)
    expect(Object.keys(t!)).not.toContain('createdBy')
  })

  it('returns null for unknown and malformed ids', async () => {
    expect(
      await loadTemplateForWizard(req, '11111111-1111-4111-8111-111111111111'),
    ).toBeNull()
    expect(await loadTemplateForWizard(req, 'not-a-uuid')).toBeNull()
  })

  it('rejects a non-admin', async () => {
    requireAdminMock.mockRejectedValue(new Response(null, { status: 403 }))
    const thrown = (await loadTemplateForWizard(req, 'x').catch(
      (e: unknown) => e,
    )) as Response
    expect(thrown.status).toBe(403)
  })
})

const BLOCK_ID = '22222222-2222-4222-8222-222222222222'
const block = (over: Record<string, unknown> = {}) => ({
  id: BLOCK_ID,
  position: 0,
  type: 'text',
  name: 'Intro',
  classes: '',
  css: '',
  compiledCss: 'client{}',
  script: '',
  ...over,
})
const withBlock = (over: Record<string, unknown> = {}, wrapper = {}) =>
  payload({
    definition: {
      version: 1,
      wrapper: {
        classes: '',
        css: '',
        compiledCss: '',
        script: '',
        ...wrapper,
      },
      blocks: [block(over)],
    },
  })
async function stored(id: string) {
  const r = await client.query<{
    check_result: Record<string, string[]> | null
    definition: {
      wrapper: { compiledCss: string }
      blocks: { compiledCss: string; script: string }[]
    }
  }>('select check_result, definition from template where id = $1', [id])
  return r.rows[0]
}

describe('saveTemplateDraft code checks', () => {
  it('stores a bad script error, keeps the draft, and a fix clears it', async () => {
    const bad = await saveTemplateDraft(
      req,
      withBlock({ script: "fetch('/x')" }),
    )
    if (!bad.ok) throw new Error('save should succeed')
    expect(bad.checkResult!['blocks.0.script']?.[0]).toContain(
      'fetch is not allowed',
    )
    const s1 = await stored(bad.id)
    expect(s1.check_result?.['blocks.0.script']).toEqual(
      bad.checkResult!['blocks.0.script'],
    )
    expect(s1.definition.blocks[0].script).toBe("fetch('/x')")

    const fixed = await saveTemplateDraft(req, {
      ...withBlock({ script: "root.classList.add('ready')" }),
      id: bad.id,
      expectedRevision: bad.revision,
    })
    if (!fixed.ok) throw new Error('save should succeed')
    expect(fixed.checkResult).toEqual({})
    expect((await stored(bad.id)).check_result).toEqual({})
  })

  it('persists compiledCss computed on the server and ignores the client value', async () => {
    const res = await saveTemplateDraft(
      req,
      withBlock({ css: 'p { color: red }' }, { css: 'p { color: blue }' }),
    )
    if (!res.ok) throw new Error()
    const s = await stored(res.id)
    expect(s.definition.blocks[0].compiledCss).toContain(
      `[data-sm-block="${BLOCK_ID}"]`,
    )
    expect(s.definition.blocks[0].compiledCss).not.toContain('client')
    expect(s.definition.wrapper.compiledCss).toContain('[data-sm-template]')
  })

  it('stores CSS errors per path and leaves compiledCss empty for the failed field', async () => {
    const res = await saveTemplateDraft(
      req,
      withBlock({ css: '@import url(https://evil.example/x.css);' }),
    )
    if (!res.ok) throw new Error()
    const s = await stored(res.id)
    expect(s.check_result?.['blocks.0.css']?.[0]).toContain(
      '@import is not allowed',
    )
    expect(s.definition.blocks[0].compiledCss).toBe('')
  })

  it('checks the wrapper script and custom Block markup', async () => {
    const res = await saveTemplateDraft(
      req,
      payload({
        definition: {
          version: 1,
          wrapper: {
            classes: '',
            css: '',
            compiledCss: '',
            script: 'document.cookie',
          },
          blocks: [
            block({
              type: 'custom',
              markup: '<img src="x" onerror="alert(1)">',
              fields: [],
            }),
          ],
        },
      }),
    )
    if (!res.ok) throw new Error()
    expect(Object.keys(res.checkResult!).sort()).toEqual([
      'blocks.0.markup',
      'wrapper.script',
    ])
  })

  it('a bad update keeps the error and bumps the revision', async () => {
    const created = await saveTemplateDraft(req, withBlock())
    if (!created.ok) throw new Error()
    const res = await saveTemplateDraft(req, {
      ...withBlock({ script: 'location.href = "x"' }),
      id: created.id,
      expectedRevision: 0,
    })
    expect(res).toMatchObject({ ok: true, revision: 1 })
    expect((await stored(created.id)).check_result).toHaveProperty(
      'blocks.0.script',
    )
  })
})
