import {
  createMemoryHistory,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router'
import { renderToString } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const getAdminAccess = vi.fn()
const getTemplateList = vi.fn()
vi.mock('../server/auth/admin.fn', () => ({
  getAdminAccess: () => getAdminAccess(),
}))
vi.mock('../server/templates/list.fn', () => ({
  getTemplateList: () => getTemplateList(),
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

describe('/admin/templates route wiring', () => {
  beforeEach(() => {
    getAdminAccess.mockReset()
    getTemplateList.mockReset()
  })

  it('anonymous is redirected before the list loads', async () => {
    getAdminAccess.mockResolvedValue('anonymous')
    const router = await load('/admin/templates')
    expect(router._serverResult?.type).toBe('redirect')
    expect(getTemplateList).not.toHaveBeenCalled()
  })

  it('non-admin gets not-found and the list is not loaded', async () => {
    getAdminAccess.mockResolvedValue('forbidden')
    const router = await load('/admin/templates')
    const html = renderToString(<RouterProvider router={router} />)
    expect(html).toContain('Page not found')
    expect(getTemplateList).not.toHaveBeenCalled()
  })

  it('admin sees the list', async () => {
    getAdminAccess.mockResolvedValue('admin')
    getTemplateList.mockResolvedValue([
      {
        id: 't1',
        name: 'Garden Party',
        status: 'draft',
        blockCount: 3,
        updatedAt: '2026-05-01T10:00:00.000Z',
      },
    ])
    const router = await load('/admin/templates')
    const html = renderToString(<RouterProvider router={router} />)
    expect(html).toContain('Garden Party')
    expect(html).toContain('noindex')
  })
})
