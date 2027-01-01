import { createHmac, randomUUID } from 'node:crypto'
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
 * Behavioral check of the ADR 0010 boundary against real Better Auth on PGlite:
 * `role` can never be set from input, and a newly created User gets role 'user'.
 */

let testDb: ReturnType<typeof drizzle>
vi.mock('../db', () => ({
  isDbConfigured: () => true,
  getDb: () => testDb,
}))

import {
  parseAdditionalUserInputFromProviderProfile,
  parseUserInput,
} from 'better-auth/db'
import { createAuth } from './auth'
import { authHandler } from './handler'
import { readAuthConfig } from './config'

const SECRET = 'test-secret-test-secret-test-secret-789'
const AUTH_ENV = {
  SITE_URL: 'http://localhost:3000',
  ['BETTER_AUTH_SECRET']: SECRET,
  ['GOOGLE_CLIENT_ID']: 'client-id-789.apps.googleusercontent.com',
  ['GOOGLE_CLIENT_SECRET']: 'google-value-for-tests',
}
const ENV_KEYS = [...Object.keys(AUTH_ENV), 'BETTER_AUTH_URL']
const savedEnv: Record<string, string | undefined> = {}
const ORIGIN = 'http://localhost:3000'

let client: PGlite
// `source` is only read when `validateUserInfo` is configured, which it is not.
const NO_SOURCE = undefined as never

function cookieFor(token: string) {
  const mac = createHmac('sha256', SECRET).update(token).digest('base64')
  return `better-auth.session_token=${encodeURIComponent(`${token}.${mac}`)}`
}

async function seedUserWithSession() {
  const suffix = randomUUID().slice(0, 8)
  const userId = `user-${suffix}`
  const token = `token-${randomUUID()}`
  await client.query(
    `insert into "user" (id, name, email, email_verified) values ($1, 'Sam Tester', $2, true)`,
    [userId, `user-${suffix}@example.com`],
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

async function roleOf(userId: string) {
  const r = await client.query<{ role: string }>(
    `select role from "user" where id = $1`,
    [userId],
  )
  return r.rows[0]?.role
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

describe('role is never writable from input', () => {
  it('POST /api/auth/update-user with role admin is rejected and the row stays user', async () => {
    const { userId, token } = await seedUserWithSession()
    const res = await authHandler(
      new Request(`${ORIGIN}/api/auth/update-user`, {
        method: 'POST',
        headers: {
          cookie: cookieFor(token),
          'content-type': 'application/json',
          Origin: ORIGIN,
        },
        body: JSON.stringify({ role: 'admin' }),
      }),
    )
    expect(res.status).toBe(400)
    expect(await roleOf(userId)).toBe('user')
  })

  it('a name update still works and does not touch role', async () => {
    const { userId, token } = await seedUserWithSession()
    const res = await authHandler(
      new Request(`${ORIGIN}/api/auth/update-user`, {
        method: 'POST',
        headers: {
          cookie: cookieFor(token),
          'content-type': 'application/json',
          Origin: ORIGIN,
        },
        body: JSON.stringify({ name: 'Renamed' }),
      }),
    )
    expect(res.status).toBe(200)
    expect(await roleOf(userId)).toBe('user')
  })

  it('a provider profile carrying role admin never reaches the stored User', async () => {
    const auth = createAuth(readAuthConfig(AUTH_ENV)!)
    const ctx = await auth.$context
    // Same step Better Auth runs on the OAuth callback before creating the User.
    const extra = parseAdditionalUserInputFromProviderProfile(
      ctx.options,
      { role: 'admin' },
      'create',
    )
    const created = await ctx.internalAdapter.createUser(
      {
        name: 'Eve',
        email: `created-${randomUUID().slice(0, 8)}@example.com`,
        emailVerified: true,
        ...extra,
      },
      NO_SOURCE,
    )
    expect(await roleOf(created.id)).toBe('user')
  })

  it('creating input with role admin is forced to the default user', async () => {
    const auth = createAuth(readAuthConfig(AUTH_ENV)!)
    const ctx = await auth.$context
    expect(parseUserInput(ctx.options, { role: 'admin' }, 'create')).toEqual({
      role: 'user',
    })
  })

  it('a fresh User created without a role gets role user', async () => {
    const auth = createAuth(readAuthConfig(AUTH_ENV)!)
    const ctx = await auth.$context
    const created = await ctx.internalAdapter.createUser(
      {
        name: 'Fresh',
        email: `fresh-${randomUUID().slice(0, 8)}@example.com`,
        emailVerified: true,
      },
      NO_SOURCE,
    )
    expect(await roleOf(created.id)).toBe('user')
  })
})
