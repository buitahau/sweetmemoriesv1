import {
  createMemoryHistory,
  createRouter,
  isRedirect,
  RouterProvider,
} from '@tanstack/react-router'
import { renderToString } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

// Only the server-fn boundary is mocked; the real route tree, beforeLoad and not-found wiring run.
const getAdminAccess = vi.fn()
vi.mock('../server/auth/admin.fn', () => ({
  getAdminAccess: () => getAdminAccess(),
}))

import { routeTree } from '../routeTree.gen'
import { NotFound } from '../components/not-found'

async function load(path: string) {
  const router = createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: [path] }),
    isServer: true,
    defaultNotFoundComponent: NotFound,
  })
  await router.load()
  return router
}

describe('/admin layout route wiring', () => {
  beforeEach(() => getAdminAccess.mockReset())

  it.each(['/admin', '/admin/anything'])(
    'anonymous %s redirects to /sign-in',
    async (path) => {
      getAdminAccess.mockResolvedValue('anonymous')
      const router = await load(path)
      const result = router._serverResult
      expect(result?.type).toBe('redirect')
      const redirect = result?.type === 'redirect' ? result.redirect : undefined
      expect(redirect && isRedirect(redirect)).toBe(true)
      expect(redirect?.headers.get('Location')).toBe('/sign-in')
    },
  )

  it('non-admin gets the not-found page without admin content', async () => {
    getAdminAccess.mockResolvedValue('forbidden')
    const router = await load('/admin')
    const html = renderToString(<RouterProvider router={router} />)
    expect(html).toContain('Page not found')
    expect(html).not.toMatch(/<h1[^>]*>Admin<\/h1>/)
  })

  it('admin sees the index with the Admin heading and noindex', async () => {
    getAdminAccess.mockResolvedValue('admin')
    const router = await load('/admin')
    expect(router._serverResult?.type).toBe('render')
    const html = renderToString(<RouterProvider router={router} />)
    expect(html).toMatch(/<h1[^>]*>Admin<\/h1>/)
    expect(html).toContain('<meta name="robots" content="noindex"/>')
  })
})
