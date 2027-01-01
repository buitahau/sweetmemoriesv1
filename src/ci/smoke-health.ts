// Post-deploy smoke check for `deploy-dev`. Run: node src/ci/smoke-health.ts <base-url>
// Passes only on 200, body exactly {"status":"ok"} and no Set-Cookie on /api/health, and
// GET /api/auth/get-session answers 200 with no Set-Cookie (503 means auth config is missing),
// and POST /api/auth/sign-in/social answers 200 with a Google URL (proves the database works).
// Keep it dependency-free and erasable-syntax-only so Node can run it directly.

import { pathToFileURL } from 'node:url'

export interface HealthResult {
  ok: boolean
  status?: number
  body?: string
  reason: string
}

export interface PollOptions {
  fetchFn?: typeof fetch
  timeoutMs?: number
  intervalMs?: number
  requestTimeoutMs?: number
  sleep?: (ms: number) => Promise<void>
  now?: () => number
  log?: (line: string) => void
}

export function healthUrl(baseUrl: string): string {
  const url = new URL(baseUrl)
  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    throw new Error(`Unsupported URL protocol: ${url.protocol}`)
  }
  return new URL('/api/health', url).toString()
}

export function authSessionUrl(baseUrl: string): string {
  return new URL('/api/auth/get-session', healthUrl(baseUrl)).toString()
}

/**
 * Limit: `get-session` without a cookie never queries the database, and the
 * server only checks that the database connection string is present. A pass proves the auth
 * config exists, not that the database is reachable or the URL is correct.
 */
export async function checkAuthSession(
  url: string,
  fetchFn: typeof fetch = fetch,
  requestTimeoutMs = 10_000,
): Promise<HealthResult> {
  let res: Response
  try {
    res = await fetchFn(url, {
      redirect: 'manual',
      signal: AbortSignal.timeout(requestTimeoutMs),
    })
  } catch (err) {
    return { ok: false, reason: `request failed: ${String(err)}` }
  }
  let body = ''
  try {
    body = await res.text()
  } catch {
    // The status alone decides the result.
  }
  const base = { status: res.status, body }
  if (res.status !== 200) {
    return {
      ok: false,
      ...base,
      reason: `auth route expected status 200, got ${res.status} (auth env or database config missing?)`,
    }
  }
  if (res.headers.has('set-cookie')) {
    return { ok: false, ...base, reason: 'auth route sets a cookie' }
  }
  return { ok: true, ...base, reason: 'auth route ok' }
}

export function signInUrl(baseUrl: string): string {
  return new URL('/api/auth/sign-in/social', healthUrl(baseUrl)).toString()
}

/**
 * Unlike `get-session`, this POST writes a Better Auth verification row, so it fails (5xx)
 * when tables or grants are missing. Needs 200 and a Google authorization URL.
 */
export async function checkSignIn(
  url: string,
  fetchFn: typeof fetch = fetch,
  requestTimeoutMs = 10_000,
): Promise<HealthResult> {
  let res: Response
  try {
    res = await fetchFn(url, {
      method: 'POST',
      redirect: 'manual',
      headers: {
        'content-type': 'application/json',
        origin: new URL(url).origin,
      },
      body: JSON.stringify({ provider: 'google', callbackURL: '/dashboard' }),
      signal: AbortSignal.timeout(requestTimeoutMs),
    })
  } catch (err) {
    return { ok: false, reason: `request failed: ${String(err)}` }
  }
  let body = ''
  try {
    body = await res.text()
  } catch {
    // The status alone decides the result.
  }
  const base = { status: res.status, body }
  if (res.status !== 200) {
    return {
      ok: false,
      ...base,
      reason: `sign-in expected status 200, got ${res.status} (database tables or grants missing?)`,
    }
  }
  let target = ''
  try {
    const parsed = JSON.parse(body) as { url?: unknown }
    target = typeof parsed.url === 'string' ? parsed.url : ''
  } catch {
    // handled below
  }
  let host = ''
  try {
    host = new URL(target).hostname
  } catch {
    // handled below
  }
  if (host !== 'accounts.google.com') {
    return {
      ok: false,
      ...base,
      reason: 'sign-in did not return a Google authorization URL',
    }
  }
  return { ok: true, ...base, reason: 'sign-in ok' }
}

export async function checkHealth(
  url: string,
  fetchFn: typeof fetch = fetch,
  requestTimeoutMs = 10_000,
): Promise<HealthResult> {
  let res: Response
  try {
    res = await fetchFn(url, {
      redirect: 'manual',
      signal: AbortSignal.timeout(requestTimeoutMs),
    })
  } catch (err) {
    return { ok: false, reason: `request failed: ${String(err)}` }
  }
  let body: string
  try {
    body = await res.text()
  } catch (err) {
    return {
      ok: false,
      status: res.status,
      reason: `reading response body failed: ${String(err)}`,
    }
  }
  const base = { status: res.status, body }
  if (res.status !== 200) {
    return {
      ok: false,
      ...base,
      reason: `expected status 200, got ${res.status}`,
    }
  }
  if (body !== '{"status":"ok"}') {
    return { ok: false, ...base, reason: 'unexpected response body' }
  }
  if (res.headers.has('set-cookie')) {
    return { ok: false, ...base, reason: 'response sets a cookie' }
  }
  return { ok: true, ...base, reason: 'healthy' }
}

export async function pollHealth(
  baseUrl: string,
  opts: PollOptions = {},
  target: 'health' | 'auth' | 'signin' = 'health',
): Promise<HealthResult> {
  const {
    fetchFn = fetch,
    timeoutMs = 60_000,
    intervalMs = 5_000,
    requestTimeoutMs = 10_000,
    sleep = (ms) => new Promise((r) => setTimeout(r, ms)),
    now = Date.now,
    log = () => {},
  } = opts
  const url =
    target === 'auth'
      ? authSessionUrl(baseUrl)
      : target === 'signin'
        ? signInUrl(baseUrl)
        : healthUrl(baseUrl)
  const check =
    target === 'auth'
      ? checkAuthSession
      : target === 'signin'
        ? checkSignIn
        : checkHealth
  const deadline = now() + timeoutMs
  let last: HealthResult
  for (;;) {
    last = await check(url, fetchFn, requestTimeoutMs)
    if (last.ok) return last
    log(
      `smoke: ${url} not healthy (${last.reason}) status=${last.status ?? 'none'} body=${JSON.stringify(last.body ?? '')}`,
    )
    if (now() + intervalMs > deadline) return last
    await sleep(intervalMs)
  }
}

async function main(): Promise<void> {
  const baseUrl = process.argv[2]
  if (!baseUrl) {
    console.error('usage: node src/ci/smoke-health.ts <base-url>')
    process.exit(2)
  }
  const override = Number(process.env.SMOKE_TIMEOUT_MS)
  const opts: PollOptions = {
    log: console.log,
    ...(process.env.SMOKE_TIMEOUT_MS &&
    Number.isFinite(override) &&
    override > 0
      ? { timeoutMs: override, intervalMs: 100 }
      : {}),
  }
  for (const target of ['health', 'auth', 'signin'] as const) {
    const result = await pollHealth(baseUrl, opts, target)
    if (!result.ok) {
      console.error(
        `smoke check FAILED: ${result.reason}; status=${result.status ?? 'none'} body=${JSON.stringify(result.body ?? '')}`,
      )
      process.exit(1)
    }
  }
  console.log(
    `smoke check passed: ${healthUrl(baseUrl)} ${authSessionUrl(baseUrl)} and ${signInUrl(baseUrl)}`,
  )
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  void main()
}
