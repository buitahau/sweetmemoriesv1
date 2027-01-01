import { beforeEach, describe, expect, it, vi } from 'vitest'

const getSessionMock = vi.fn()
vi.mock('./session', () => ({ getSession: (r: Request) => getSessionMock(r) }))

let role: string | undefined
vi.mock('../db', () => ({
  getDb: () => ({
    select: () => ({
      from: () => ({
        where: () => ({
          limit: async () => (role === undefined ? [] : [{ role }]),
        }),
      }),
    }),
  }),
}))

import { loadAdminAccess, requireAdmin, resolveAdminAccess } from './admin'

const req = new Request('http://localhost:3000/admin')

beforeEach(() => {
  getSessionMock.mockReset()
  role = undefined
})

describe('resolveAdminAccess', () => {
  it('is anonymous without a session', async () => {
    getSessionMock.mockResolvedValue(null)
    expect(await resolveAdminAccess(req)).toBe('anonymous')
  })

  it('is forbidden for role user', async () => {
    getSessionMock.mockResolvedValue({ user: { id: 'u1', role: 'user' } })
    role = 'user'
    expect(await resolveAdminAccess(req)).toBe('forbidden')
  })

  it('is admin for role admin', async () => {
    getSessionMock.mockResolvedValue({ user: { id: 'u1' } })
    role = 'admin'
    expect(await resolveAdminAccess(req)).toBe('admin')
  })

  it('is forbidden when the User row is gone', async () => {
    getSessionMock.mockResolvedValue({ user: { id: 'u1' } })
    expect(await resolveAdminAccess(req)).toBe('forbidden')
  })

  it('uses the database role, not the (stale) session role', async () => {
    getSessionMock.mockResolvedValue({ user: { id: 'u1', role: 'admin' } })
    role = 'user'
    expect(await resolveAdminAccess(req)).toBe('forbidden')
  })

  it('role revoked mid-session: the same session goes from admin to forbidden', async () => {
    getSessionMock.mockResolvedValue({ user: { id: 'u1' } })
    role = 'admin'
    expect(await resolveAdminAccess(req)).toBe('admin')
    role = 'user'
    expect(await resolveAdminAccess(req)).toBe('forbidden')
  })
})

describe('requireAdmin', () => {
  it('returns the user id for an Admin', async () => {
    getSessionMock.mockResolvedValue({ user: { id: 'u1' } })
    role = 'admin'
    expect(await requireAdmin(req)).toEqual({ userId: 'u1' })
  })

  it('throws 401 when signed out', async () => {
    getSessionMock.mockResolvedValue(null)
    const thrown = (await requireAdmin(req).catch(
      (e: unknown) => e,
    )) as Response
    expect(thrown).toBeInstanceOf(Response)
    expect(thrown.status).toBe(401)
    expect(thrown.headers.get('Cache-Control')).toBe('no-store')
  })

  it('throws 403 for a non-admin', async () => {
    getSessionMock.mockResolvedValue({ user: { id: 'u1' } })
    role = 'user'
    const thrown = (await requireAdmin(req).catch(
      (e: unknown) => e,
    )) as Response
    expect(thrown.status).toBe(403)
  })
})

describe('loadAdminAccess', () => {
  it.each([
    ['anonymous', null, undefined],
    ['forbidden', { user: { id: 'u1' } }, 'user'],
    ['admin', { user: { id: 'u1' } }, 'admin'],
  ])('%s: sets no-store and noindex', async (expected, session, r) => {
    getSessionMock.mockResolvedValue(session)
    role = r
    const headers = new Map<string, string>()
    const access = await loadAdminAccess(req, (n, v) => headers.set(n, v))
    expect(access).toBe(expected)
    expect(headers.get('Cache-Control')).toBe('no-store')
    expect(headers.get('X-Robots-Tag')).toBe('noindex')
  })
})
