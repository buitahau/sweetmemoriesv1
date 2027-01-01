import { createHmac, randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { PGlite } from '@electric-sql/pglite'
import { drizzle } from 'drizzle-orm/pglite'
import { migrate } from 'drizzle-orm/pglite/migrator'
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest'

/**
 * The /admin guard with real Better Auth and an in-process Postgres: seeded User and
 * Session rows plus a cookie signed the way Better Auth signs it (dashboard.session.test.ts pattern).
 */

let testDb: ReturnType<typeof drizzle>
vi.mock('../db', () => ({
  isDbConfigured: () => true,
  getDb: () => testDb,
}))

import { loadAdminAccess, requireAdmin } from './admin'

const SECRET = 'test-secret-test-secret-test-secret-adm'
const AUTH_ENV = {
  SITE_URL: 'http://localhost:3000',
  ['BETTER_AUTH_SECRET']: SECRET,
  ['GOOGLE_CLIENT_ID']: 'client-id-adm.apps.googleusercontent.com',
  ['GOOGLE_CLIENT_SECRET']: 'google-value-for-tests',
}
const ENV_KEYS = [...Object.keys(AUTH_ENV), 'BETTER_AUTH_URL']
const savedEnv: Record<string, string | undefined> = {}
let client: PGlite

function cookieFor(token: string, secret = SECRET) {
  const mac = createHmac('sha256', secret).update(token).digest('base64')
  return `better-auth.session_token=${encodeURIComponent(`${token}.${mac}`)}`
}

async function seed(role: 'user' | 'admin') {
  const suffix = randomUUID().slice(0, 8)
  const userId = `user-${suffix}`
  const token = `token-${randomUUID()}`
  await client.query(
    `insert into "user" (id, name, email, email_verified, role) values ($1, 'Ada Admin', $2, true, $3)`,
    [userId, `user-${suffix}@example.com`, role],
  )
  await client.query(
    `insert into session (id, expires_at, token, updated_at, user_id) values ($1, $2, $3, now(), $4)`,
    [
      `session-${suffix}`,
      new Date(Date.now() + 7 * 864e5).toISOString(),
      token,
      userId,
    ],
  )
  return { userId, token }
}

function adminRequest(cookie?: string) {
  return new Request('http://localhost:3000/admin', {
    headers: cookie ? { cookie } : {},
  })
}

async function load(request: Request) {
  const headers = new Map<string, string>()
  const access = await loadAdminAccess(request, (n, v) => headers.set(n, v))
  return { access, headers }
}

beforeAll(async () => {
  client = new PGlite()
  testDb = drizzle(client)
  await migrate(testDb, { migrationsFolder: join(process.cwd(), 'drizzle') })
  for (const k of ENV_KEYS) savedEnv[k] = process.env[k]
})

afterAll(async () => {
  await client.close()
  for (const k of ENV_KEYS) {
    if (savedEnv[k] === undefined) delete process.env[k]
    else process.env[k] = savedEnv[k]
  }
})

beforeEach(() => {
  for (const k of ENV_KEYS) delete process.env[k]
  Object.assign(process.env, AUTH_ENV)
})

describe('/admin guard with a real signed session cookie', () => {
  it('admin: access admin, no-store and noindex', async () => {
    const ada = await seed('admin')
    const { access, headers } = await load(adminRequest(cookieFor(ada.token)))
    expect(access).toBe('admin')
    expect(headers.get('Cache-Control')).toBe('no-store')
    expect(headers.get('X-Robots-Tag')).toBe('noindex')
  })

  it('user: forbidden (404 page), still no-store and noindex', async () => {
    const sam = await seed('user')
    const { access, headers } = await load(adminRequest(cookieFor(sam.token)))
    expect(access).toBe('forbidden')
    expect(headers.get('Cache-Control')).toBe('no-store')
    expect(headers.get('X-Robots-Tag')).toBe('noindex')
  })

  it('no cookie: anonymous, still no-store and noindex', async () => {
    const { access, headers } = await load(adminRequest())
    expect(access).toBe('anonymous')
    expect(headers.get('Cache-Control')).toBe('no-store')
    expect(headers.get('X-Robots-Tag')).toBe('noindex')
  })

  it('cookie signed with the wrong secret is anonymous', async () => {
    const ada = await seed('admin')
    const { access } = await load(adminRequest(cookieFor(ada.token, 'nope')))
    expect(access).toBe('anonymous')
  })

  it('role revoked mid-session: the same cookie goes from admin to forbidden', async () => {
    const ada = await seed('admin')
    const cookie = cookieFor(ada.token)
    expect((await load(adminRequest(cookie))).access).toBe('admin')
    await client.query(`update "user" set role = 'user' where id = $1`, [
      ada.userId,
    ])
    expect((await load(adminRequest(cookie))).access).toBe('forbidden')
    const thrown = (await requireAdmin(adminRequest(cookie)).catch(
      (e: unknown) => e,
    )) as Response
    expect(thrown.status).toBe(403)
  })

  it('role granted mid-session takes effect on the next request', async () => {
    const sam = await seed('user')
    const cookie = cookieFor(sam.token)
    expect((await load(adminRequest(cookie))).access).toBe('forbidden')
    await client.query(`update "user" set role = 'admin' where id = $1`, [
      sam.userId,
    ])
    expect(await requireAdmin(adminRequest(cookie))).toEqual({
      userId: sam.userId,
    })
  })
})

/** The SQL block that follows a "## <heading>" in docs/infra/admin-role.md, with the example email swapped. */
function docSql(heading: string, email: string) {
  const doc = readFileSync(
    join(process.cwd(), 'docs/infra/admin-role.md'),
    'utf8',
  )
  const section = doc.split(`## ${heading}`)[1] ?? ''
  const sql = /```sql\n([\s\S]*?)```/.exec(section)?.[1]
  if (!sql) throw new Error(`no sql block under "${heading}"`)
  return sql.replace('ada@example.com', email)
}

describe('documented grant and revoke SQL drives the /admin guard', () => {
  it('grant: forbidden then admin; revoke: forbidden again, same cookie, no sign-out', async () => {
    const sam = await seed('user')
    const email = (
      await client.query<{ email: string }>(
        `select email from "user" where id = $1`,
        [sam.userId],
      )
    ).rows[0].email
    const cookie = cookieFor(sam.token)
    expect((await load(adminRequest(cookie))).access).toBe('forbidden')

    const granted = await client.query(docSql('Grant', email.toUpperCase()))
    expect(granted.rows).toHaveLength(1)
    const { access, headers } = await load(adminRequest(cookie))
    expect(access).toBe('admin')
    expect(headers.get('Cache-Control')).toBe('no-store')
    expect(headers.get('X-Robots-Tag')).toBe('noindex')

    const revoked = await client.query(docSql('Revoke', email))
    expect(revoked.rows).toHaveLength(1)
    expect((await load(adminRequest(cookie))).access).toBe('forbidden')
  })

  it('the documented SQL matches nobody for an unknown email, so access is unchanged', async () => {
    const sam = await seed('user')
    const granted = await client.query(docSql('Grant', 'nobody@example.com'))
    expect(granted.rows).toHaveLength(0)
    expect((await load(adminRequest(cookieFor(sam.token)))).access).toBe(
      'forbidden',
    )
  })
})
