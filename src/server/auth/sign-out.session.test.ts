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
 * Sign-out end to end on the server: real Better Auth, in-process Postgres, a seeded
 * User with two Sessions and a cookie signed like e2e/helpers.py sign_cookie_value.
 * Covers US-dashboard-home-3.1 (Session row deleted, cookie cleared), 3.2 (get-session
 * returns null afterwards) and 3.3 (a second Session of the same User survives).
 */

let testDb: ReturnType<typeof drizzle>
vi.mock('../db', () => ({
  isDbConfigured: () => true,
  getDb: () => testDb,
}))

import { authHandler } from './handler'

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

function cookieFor(token: string) {
  const mac = createHmac('sha256', SECRET).update(token).digest('base64')
  return `better-auth.session_token=${encodeURIComponent(`${token}.${mac}`)}`
}

async function seedUserWithSessions() {
  const suffix = randomUUID().slice(0, 8)
  const userId = `user-${suffix}`
  await client.query(
    `insert into "user" (id, name, email, email_verified) values ($1, 'Sam Tester', $2, true)`,
    [userId, `user-${suffix}@example.com`],
  )
  const tokens: string[] = []
  for (const n of [1, 2]) {
    const token = `token-${randomUUID()}`
    tokens.push(token)
    await client.query(
      `insert into session (id, expires_at, token, updated_at, user_id) values ($1, $2, $3, now(), $4)`,
      [
        `session-${suffix}-${n}`,
        new Date(Date.now() + 7 * 864e5).toISOString(),
        token,
        userId,
      ],
    )
  }
  return { userId, tokens }
}

async function sessionCount(token: string) {
  const r = await client.query(`select 1 from session where token = $1`, [
    token,
  ])
  return r.rows.length
}

function signOut(cookie: string, origin: string | null = ORIGIN) {
  const headers: Record<string, string> = {
    cookie,
    'content-type': 'application/json',
  }
  if (origin) headers.Origin = origin
  return authHandler(
    new Request(`${ORIGIN}/api/auth/sign-out`, {
      method: 'POST',
      headers,
      body: '{}',
    }),
  )
}

function getSessionBody(cookie: string) {
  return authHandler(
    new Request(`${ORIGIN}/api/auth/get-session`, { headers: { cookie } }),
  ).then((r) => r.json())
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

describe('POST /api/auth/sign-out with a real session cookie', () => {
  it('sanity: the seeded cookie is a live session before sign-out', async () => {
    const { userId, tokens } = await seedUserWithSessions()
    const body = await getSessionBody(cookieFor(tokens[0]))
    expect(body?.user?.id).toBe(userId)
  })

  it('US-3.1: deletes the Session row and clears the cookie with Max-Age=0', async () => {
    const { tokens } = await seedUserWithSessions()
    const res = await signOut(cookieFor(tokens[0]))
    expect(res.status).toBe(200)
    expect(await sessionCount(tokens[0])).toBe(0)
    const setCookie = res.headers.get('set-cookie') ?? ''
    expect(setCookie).toMatch(/better-auth\.session_token=;/)
    expect(setCookie).toMatch(/Max-Age=0/i)
  })

  it('US-3.2: get-session returns null for the old cookie afterwards', async () => {
    const { tokens } = await seedUserWithSessions()
    const cookie = cookieFor(tokens[0])
    await signOut(cookie)
    expect(await getSessionBody(cookie)).toBeNull()
  })

  it('US-3.3: a second Session of the same User survives', async () => {
    const { userId, tokens } = await seedUserWithSessions()
    await signOut(cookieFor(tokens[0]))
    expect(await sessionCount(tokens[1])).toBe(1)
    const body = await getSessionBody(cookieFor(tokens[1]))
    expect(body?.user?.id).toBe(userId)
  })

  it('a foreign Origin is refused and the Session stays', async () => {
    const { tokens } = await seedUserWithSessions()
    const res = await signOut(cookieFor(tokens[0]), 'https://evil.example')
    expect(res.status).toBe(403)
    expect(await sessionCount(tokens[0])).toBe(1)
  })
})
