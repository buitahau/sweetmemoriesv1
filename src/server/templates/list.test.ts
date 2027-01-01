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

import { listTemplates } from './list'

const req = new Request('http://localhost:3000/admin/templates')
let client: PGlite

async function seedTemplate(
  name: string,
  status: string,
  blocks: number,
  updatedAt: string,
) {
  const definition = {
    version: 1,
    wrapper: { classes: '', css: '', compiledCss: '', script: '' },
    blocks: Array.from({ length: blocks }, () => ({})),
  }
  await client.query(
    `insert into template (name, status, definition, created_by, updated_at) values ($1, $2, $3::jsonb, 'bob', $4)`,
    [name, status, JSON.stringify(definition), updatedAt],
  )
}

beforeAll(async () => {
  client = new PGlite()
  testDb = drizzle(client)
  await migrate(testDb, { migrationsFolder: join(process.cwd(), 'drizzle') })
  await client.query(
    `insert into "user" (id, name, email, email_verified, role) values ('bob', 'Bob', 'bob@example.com', true, 'admin')`,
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

describe('listTemplates', () => {
  it('returns an empty list when there are no Templates', async () => {
    expect(await listTemplates(req)).toEqual([])
  })

  it('sorts by updatedAt descending', async () => {
    await seedTemplate('Old', 'approved', 5, '2026-01-01T00:00:00Z')
    await seedTemplate('New', 'draft', 3, '2026-03-01T00:00:00Z')
    await seedTemplate('Mid', 'rejected', 0, '2026-02-01T00:00:00Z')
    const list = await listTemplates(req)
    expect(list.map((t) => t.name)).toEqual(['New', 'Mid', 'Old'])
    expect(list.map((t) => t.blockCount)).toEqual([3, 0, 5])
    expect(list[0].updatedAt).toBe('2026-03-01T00:00:00.000Z')
  })

  it('returns exactly id, name, status, blockCount, updatedAt (no created_by, no email)', async () => {
    await seedTemplate('Garden Party', 'draft', 2, '2026-03-01T00:00:00Z')
    const list = await listTemplates(req)
    expect(Object.keys(list[0]).sort()).toEqual([
      'blockCount',
      'id',
      'name',
      'status',
      'updatedAt',
    ])
    const json = JSON.stringify(list)
    expect(json).not.toContain('bob')
    expect(json).not.toContain('example.com')
  })

  it('returns names verbatim (escaping is the page job)', async () => {
    await seedTemplate(
      '<img src=x onerror=alert(1)>',
      'draft',
      1,
      '2026-03-01T00:00:00Z',
    )
    expect((await listTemplates(req))[0].name).toBe(
      '<img src=x onerror=alert(1)>',
    )
  })

  it('sets no-store and noindex headers', async () => {
    const headers = new Map<string, string>()
    await listTemplates(req, (n, v) => headers.set(n, v))
    expect(headers.get('Cache-Control')).toBe('no-store')
    expect(headers.get('X-Robots-Tag')).toBe('noindex')
  })

  it.each([401, 403])(
    'rejects with %i and reads no data for a non-admin',
    async (status) => {
      await seedTemplate('Secret', 'draft', 1, '2026-03-01T00:00:00Z')
      requireAdminMock.mockRejectedValue(new Response(null, { status }))
      const thrown = (await listTemplates(req).catch(
        (e: unknown) => e,
      )) as Response
      expect(thrown).toBeInstanceOf(Response)
      expect(thrown.status).toBe(status)
    },
  )
})
