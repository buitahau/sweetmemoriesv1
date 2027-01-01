import { spawn, spawnSync } from 'node:child_process'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { resolve } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import {
  authSessionUrl,
  checkAuthSession,
  checkHealth,
  checkSignIn,
  healthUrl,
  pollHealth,
  signInUrl,
} from './smoke-health'

const ok = () =>
  new Response('{"status":"ok"}', {
    status: 200,
    headers: { 'content-type': 'application/json' },
  })

const fetchOf = (...responses: Array<() => Response | Promise<Response>>) => {
  const fn = vi.fn()
  responses.forEach((r) => fn.mockImplementationOnce(() => r()))
  return fn as unknown as typeof fetch & ReturnType<typeof vi.fn>
}

describe('healthUrl', () => {
  it('appends /api/health to the base URL', () => {
    expect(healthUrl('https://x.workers.dev')).toBe(
      'https://x.workers.dev/api/health',
    )
    expect(healthUrl('https://x.workers.dev/some/path')).toBe(
      'https://x.workers.dev/api/health',
    )
  })
  it('rejects non-http protocols and invalid URLs', () => {
    expect(() => healthUrl('file:///etc/passwd')).toThrow()
    expect(() => healthUrl('not a url')).toThrow()
  })
})

describe('checkHealth', () => {
  it('passes on 200 with the exact body and no cookie', async () => {
    expect((await checkHealth('https://x/api/health', fetchOf(ok))).ok).toBe(
      true,
    )
  })
  it('fails on non-200 and reports status and body', async () => {
    const r = await checkHealth(
      'https://x/api/health',
      fetchOf(() => new Response('nope', { status: 404 })),
    )
    expect(r).toMatchObject({ ok: false, status: 404, body: 'nope' })
  })
  it('fails on a wrong body, including extra fields', async () => {
    for (const body of [
      '{"status":"ok","env":"dev"}',
      '{"status":"down"}',
      '',
    ]) {
      const r = await checkHealth(
        'https://x/api/health',
        fetchOf(() => new Response(body, { status: 200 })),
      )
      expect(r.ok).toBe(false)
    }
  })
  it('fails when Set-Cookie is present', async () => {
    const r = await checkHealth(
      'https://x/api/health',
      fetchOf(
        () =>
          new Response('{"status":"ok"}', {
            status: 200,
            headers: { 'set-cookie': 'a=b' },
          }),
      ),
    )
    expect(r).toMatchObject({ ok: false, reason: 'response sets a cookie' })
  })
  it('fails (does not throw) when reading the body fails', async () => {
    const res = {
      status: 200,
      headers: new Headers(),
      text: () => Promise.reject(new Error('reset')),
    } as unknown as Response
    const r = await checkHealth('https://x/api/health', () =>
      Promise.resolve(res),
    )
    expect(r.ok).toBe(false)
  })
  it('fails on a network error', async () => {
    const r = await checkHealth(
      'https://x/api/health',
      fetchOf(() => Promise.reject(new Error('boom'))),
    )
    expect(r.ok).toBe(false)
    expect(r.reason).toContain('boom')
  })
})

describe('checkAuthSession', () => {
  const session = () => new Response('null', { status: 200 })
  it('builds the get-session URL', () => {
    expect(authSessionUrl('https://x.workers.dev/p')).toBe(
      'https://x.workers.dev/api/auth/get-session',
    )
  })
  it('passes on 200 with no cookie', async () => {
    expect((await checkAuthSession('https://x/a', fetchOf(session))).ok).toBe(
      true,
    )
  })
  it('fails on 503 (auth config missing)', async () => {
    const r = await checkAuthSession(
      'https://x/a',
      fetchOf(
        () =>
          new Response('{"error":"Sign-in is unavailable."}', { status: 503 }),
      ),
    )
    expect(r).toMatchObject({ ok: false, status: 503 })
  })
  it('fails when Set-Cookie is present', async () => {
    const r = await checkAuthSession(
      'https://x/a',
      fetchOf(
        () =>
          new Response('null', {
            status: 200,
            headers: { 'set-cookie': 'a=b' },
          }),
      ),
    )
    expect(r.ok).toBe(false)
  })
  it('fails on a network error', async () => {
    const r = await checkAuthSession('https://x/a', (async () => {
      throw new Error('down')
    }) as unknown as typeof fetch)
    expect(r.ok).toBe(false)
  })
})

describe('checkSignIn', () => {
  const google = () =>
    new Response(
      JSON.stringify({
        url: 'https://accounts.google.com/o/oauth2/v2/auth?x=1',
        redirect: true,
      }),
      { status: 200 },
    )
  it('builds the sign-in URL', () => {
    expect(signInUrl('https://x.workers.dev/p')).toBe(
      'https://x.workers.dev/api/auth/sign-in/social',
    )
  })
  it('passes on 200 with a Google URL and POSTs the expected body', async () => {
    const f = fetchOf(google)
    const r = await checkSignIn('https://x.dev/api/auth/sign-in/social', f)
    expect(r.ok).toBe(true)
    const init = (f as unknown as ReturnType<typeof vi.fn>).mock.calls[0][1]
    expect(init.method).toBe('POST')
    expect(JSON.parse(init.body)).toEqual({
      provider: 'google',
      callbackURL: '/dashboard',
    })
    expect(init.headers.origin).toBe('https://x.dev')
  })
  it('fails on 500 (database tables or grants missing)', async () => {
    const r = await checkSignIn(
      'https://x.dev/a',
      fetchOf(() => new Response('', { status: 500 })),
    )
    expect(r).toMatchObject({ ok: false, status: 500 })
    expect(r.reason).toContain('got 500')
  })
  it('fails on 200 with a non-Google URL', async () => {
    const r = await checkSignIn(
      'https://x.dev/a',
      fetchOf(
        () =>
          new Response(JSON.stringify({ url: 'https://evil.example/' }), {
            status: 200,
          }),
      ),
    )
    expect(r.ok).toBe(false)
    expect(r.reason).toContain('Google')
  })
  it('fails on 200 with a non-JSON body and on a network error', async () => {
    expect(
      (
        await checkSignIn(
          'https://x.dev/a',
          fetchOf(() => new Response('nope')),
        )
      ).ok,
    ).toBe(false)
    const r = await checkSignIn('https://x.dev/a', (async () => {
      throw new Error('down')
    }) as unknown as typeof fetch)
    expect(r.ok).toBe(false)
  })
})

describe('pollHealth', () => {
  it('retries until healthy', async () => {
    const fetchFn = fetchOf(
      () => new Response('', { status: 503 }),
      () => new Response('', { status: 503 }),
      ok,
    )
    const sleep = vi.fn(async () => {})
    const r = await pollHealth('https://x', { fetchFn, sleep, intervalMs: 1 })
    expect(r.ok).toBe(true)
    expect(fetchFn).toHaveBeenCalledTimes(3)
    expect(sleep).toHaveBeenCalledTimes(2)
  })
  it('gives up after the timeout and returns the last failure', async () => {
    let t = 0
    const fetchFn = vi.fn(async () => new Response('bad', { status: 500 }))
    const r = await pollHealth('https://x', {
      fetchFn: fetchFn as unknown as typeof fetch,
      timeoutMs: 60_000,
      intervalMs: 5_000,
      now: () => t,
      sleep: async (ms) => {
        t += ms
      },
    })
    expect(r).toMatchObject({ ok: false, status: 500, body: 'bad' })
    expect(fetchFn.mock.calls.length).toBeGreaterThan(1)
    expect(fetchFn.mock.calls.length).toBeLessThanOrEqual(13)
    expect(t).toBeLessThanOrEqual(60_000)
  })
})

describe('smoke-health CLI (entry point)', () => {
  const script = resolve(__dirname, 'smoke-health.ts')
  const run = (args: Array<string>) =>
    spawnSync(process.execPath, [script, ...args], {
      encoding: 'utf8',
      timeout: 30_000,
    })
  const serve = async (status: number, body: string, authStatus = 200) => {
    const server = createServer((req, res) => {
      const auth = req.url?.startsWith('/api/auth/')
      const signIn = req.url?.startsWith('/api/auth/sign-in/')
      res.writeHead(auth ? authStatus : status, {
        'content-type': 'application/json',
      })
      res.end(
        signIn
          ? '{"url":"https://accounts.google.com/o/oauth2/v2/auth"}'
          : auth
            ? 'null'
            : body,
      )
    })
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', r))
    const { port } = server.address() as AddressInfo
    return { url: `http://127.0.0.1:${port}`, server }
  }
  const spawnAsync = (args: Array<string>) =>
    new Promise<{ code: number | null; out: string; err: string }>((res) => {
      const p = spawn(process.execPath, [script, ...args], {
        env: { ...process.env, SMOKE_TIMEOUT_MS: '500' },
      })
      let out = ''
      let err = ''
      p.stdout.on('data', (d) => (out += d))
      p.stderr.on('data', (d) => (err += d))
      p.on('close', (code) => res({ code, out, err }))
    })

  it('exits 2 with usage when no URL is given', () => {
    const r = run([])
    expect(r.status).toBe(2)
    expect(r.stderr).toContain('usage')
  })

  it('exits 0 against a healthy server', async () => {
    const { url, server } = await serve(200, '{"status":"ok"}')
    try {
      const r = await spawnAsync([url])
      expect(r.code).toBe(0)
      expect(r.out).toContain('smoke check passed')
    } finally {
      server.close()
    }
  })

  it('exits 1 when health is ok but /api/auth/get-session answers 503', async () => {
    const { url, server } = await serve(200, '{"status":"ok"}', 503)
    try {
      const r = await spawnAsync([url])
      expect(r.code).toBe(1)
      expect(r.err).toContain('auth route expected status 200')
      expect(r.err).toContain('status=503')
    } finally {
      server.close()
    }
  })

  it('exits 1 and prints status and body against an unhealthy server', async () => {
    const { url, server } = await serve(500, 'boom')
    try {
      const r = await spawnAsync([url])
      expect(r.code).toBe(1)
      expect(r.err).toContain('smoke check FAILED')
      expect(r.err).toContain('status=500')
      expect(r.err).toContain('boom')
    } finally {
      server.close()
    }
  })
})
