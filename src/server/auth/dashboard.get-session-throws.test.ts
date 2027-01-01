import { beforeEach, describe, expect, it, vi } from 'vitest'

// US-dashboard-home-1.5: Better Auth's getSession throws. The real getSession
// swallows it (logged) and returns null, so the dashboard loader reports "no
// session" and the route redirects to /sign-in with no dashboard data.
// The redirect itself is covered by src/routes/-dashboard.wiring.test.tsx.
const apiGetSession = vi.fn()
vi.mock('./auth', () => ({
  createAuth: () => ({ api: { getSession: apiGetSession } }),
}))
vi.mock('./config', () => ({
  readAuthConfig: () => ({ secret: 'test-secret' }),
}))
vi.mock('../db', () => ({ isDbConfigured: () => true }))
vi.mock('./handler', () => ({ logAuthError: vi.fn() }))
vi.mock('@tanstack/react-start/server', () => ({ getRequest: vi.fn() }))

import { loadDashboard } from './dashboard'

describe('loadDashboard when getSession throws (1.5)', () => {
  const setHeader = vi.fn()
  beforeEach(() => {
    apiGetSession.mockReset()
    setHeader.mockReset()
  })

  it.each([
    ['an Error', new Error('db down')],
    ['a non-Error value', 'boom'],
  ])(
    'returns null (redirect) and no data when it throws %s',
    async (_l, err) => {
      apiGetSession.mockRejectedValue(err)
      const result = await loadDashboard(
        new Request('http://localhost:3000/dashboard', {
          headers: { cookie: 'better-auth.session_token=anything' },
        }),
        setHeader,
      )
      expect(result).toBeNull()
      expect(setHeader).toHaveBeenCalledWith('Cache-Control', 'no-store')
      expect(setHeader).toHaveBeenCalledWith('X-Robots-Tag', 'noindex')
    },
  )
})
