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

import { saveTemplateDraft } from './save'
import { submitTemplateForReview } from './submit'

const req = new Request('http://localhost:3000/admin/templates')
let client: PGlite

const block = (over: Record<string, unknown> = {}) => ({
  id: '11111111-1111-4111-8111-111111111111',
  position: 0,
  type: 'text',
  name: 'Intro',
  classes: '',
  css: '',
  compiledCss: '',
  script: '',
  ...over,
})
const definition = (blocks: unknown[]) => ({
  version: 1,
  wrapper: { classes: '', css: '', compiledCss: '', script: '' },
  blocks,
})
const payload = (blocks: unknown[], over: Record<string, unknown> = {}) => ({
  name: 'Garden Party',
  description: '',
  definition: definition(blocks),
  ...over,
})

async function create(blocks: unknown[] = [block()]) {
  const r = await saveTemplateDraft(req, payload(blocks))
  if (!r.ok) throw new Error('create failed')
  return r
}
async function row(id: string) {
  const r = await client.query<{
    status: string
    revision: number
    submitted_at: Date | null
  }>('select status, revision, submitted_at from template where id = $1', [id])
  return r.rows[0]
}
async function setStatus(id: string, status: string) {
  await client.query('update template set status = $1 where id = $2', [
    status,
    id,
  ])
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

describe('submitTemplateForReview', () => {
  it('moves a draft to in_review, sets submitted_at and returns the new revision', async () => {
    const t = await create()
    const headers = new Map<string, string>()
    const res = await submitTemplateForReview(
      req,
      { templateId: t.id, expectedRevision: t.revision },
      (n, v) => headers.set(n, v),
    )
    expect(res).toEqual({ ok: true, revision: 1, status: 'in_review' })
    const saved = await row(t.id)
    expect(saved.status).toBe('in_review')
    expect(saved.revision).toBe(1)
    expect(saved.submitted_at).not.toBeNull()
    expect(headers.get('Cache-Control')).toBe('no-store')
  })

  it('submits a rejected Template', async () => {
    const t = await create()
    await setStatus(t.id, 'rejected')
    const res = await submitTemplateForReview(req, {
      templateId: t.id,
      expectedRevision: 0,
    })
    expect(res.ok).toBe(true)
  })

  it('is blocked with check errors and changes nothing', async () => {
    const t = await create([block({ script: "fetch('/x')" })])
    const res = await submitTemplateForReview(req, {
      templateId: t.id,
      expectedRevision: t.revision,
    })
    expect(res).toMatchObject({ ok: false, error: 'checks_failed' })
    expect(await row(t.id)).toMatchObject({ status: 'draft', revision: 0 })
  })

  it('is blocked with 0 Blocks', async () => {
    const t = await create([])
    const res = await submitTemplateForReview(req, {
      templateId: t.id,
      expectedRevision: t.revision,
    })
    expect(res).toEqual({ ok: false, error: 'no_blocks' })
    expect((await row(t.id)).status).toBe('draft')
  })

  it('is blocked when the stored definition is invalid', async () => {
    const t = await create()
    await client.query(
      `update template set definition = '{"version":2}'::jsonb where id = $1`,
      [t.id],
    )
    const res = await submitTemplateForReview(req, {
      templateId: t.id,
      expectedRevision: 0,
    })
    expect(res).toMatchObject({ ok: false, error: 'validation' })
    expect((await row(t.id)).status).toBe('draft')
  })

  it.each(['in_review', 'approved'])(
    'is blocked from %s with not_editable',
    async (status) => {
      const t = await create()
      await setStatus(t.id, status)
      const res = await submitTemplateForReview(req, {
        templateId: t.id,
        expectedRevision: 0,
      })
      expect(res).toEqual({ ok: false, error: 'not_editable', status })
      expect((await row(t.id)).revision).toBe(0)
    },
  )

  it('gives conflict for a stale revision and changes nothing', async () => {
    const t = await create()
    const res = await submitTemplateForReview(req, {
      templateId: t.id,
      expectedRevision: 5,
    })
    expect(res).toEqual({ ok: false, error: 'conflict' })
    expect(await row(t.id)).toMatchObject({ status: 'draft', revision: 0 })
  })

  it('gives not_found for unknown and malformed ids', async () => {
    for (const templateId of [
      '22222222-2222-4222-8222-222222222222',
      'nope',
      undefined,
    ]) {
      const res = await submitTemplateForReview(req, {
        templateId,
        expectedRevision: 0,
      })
      expect(res).toEqual({ ok: false, error: 'not_found' })
    }
  })

  it('requires a numeric expectedRevision', async () => {
    const t = await create()
    const res = await submitTemplateForReview(req, { templateId: t.id })
    expect(res).toMatchObject({ ok: false, error: 'validation' })
  })

  it.each([401, 403])('rejects %i and changes nothing', async (status) => {
    const t = await create()
    requireAdminMock.mockRejectedValue(new Response(null, { status }))
    const thrown = await submitTemplateForReview(req, {
      templateId: t.id,
      expectedRevision: 0,
    }).catch((e: Response) => e)
    expect((thrown as Response).status).toBe(status)
    expect((await row(t.id)).status).toBe('draft')
  })

  it('rejects a save after submit as not_editable', async () => {
    const t = await create()
    const sub = await submitTemplateForReview(req, {
      templateId: t.id,
      expectedRevision: 0,
    })
    if (!sub.ok) throw new Error('submit failed')
    const res = await saveTemplateDraft(req, {
      ...payload([block()]),
      id: t.id,
      expectedRevision: sub.revision,
    })
    expect(res).toEqual({
      ok: false,
      error: 'not_editable',
      status: 'in_review',
    })
  })
})
