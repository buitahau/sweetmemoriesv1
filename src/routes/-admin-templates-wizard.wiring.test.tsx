import {
  createMemoryHistory,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router'
import { renderToString } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const getAdminAccess = vi.fn()
const getTemplateForWizard = vi.fn()
vi.mock('../server/auth/admin.fn', () => ({
  getAdminAccess: () => getAdminAccess(),
}))
vi.mock('../server/templates/save.fn', () => ({
  getTemplateForWizard: (arg: { data: string }) => getTemplateForWizard(arg),
  saveTemplateDraftFn: vi.fn(),
}))

vi.mock('../server/templates/list.fn', () => ({
  getTemplateList: () => Promise.resolve([]),
}))

import { routeTree } from '../routeTree.gen'
import { NotFound } from '../components/not-found'

const ID = '11111111-1111-4111-8111-111111111111'
const template = {
  id: ID,
  name: 'Garden Party',
  description: '',
  status: 'draft',
  revision: 1,
  checkResult: null,
  definition: {
    version: 1,
    wrapper: { classes: '', css: '', compiledCss: '', script: '' },
    blocks: [
      {
        id: '22222222-2222-4222-8222-222222222222',
        position: 0,
        type: 'text',
        name: 'Hero',
        classes: '',
        css: '',
        compiledCss: '',
        script: '',
      },
    ],
  },
}

async function load(path: string) {
  const router = createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: [path] }),
    isServer: true,
    defaultNotFoundComponent: NotFound,
  })
  await router.load()
  const result = router._serverResult
  return result?.type === 'redirect'
    ? result.redirect.headers.get('Location')
    : null
}

async function render(path: string) {
  const router = createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: [path] }),
    isServer: true,
    defaultNotFoundComponent: NotFound,
  })
  await router.load()
  return renderToString(<RouterProvider router={router} />)
}

describe('/admin/templates wizard routes', () => {
  beforeEach(() => {
    getAdminAccess.mockReset().mockResolvedValue('admin')
    getTemplateForWizard.mockReset()
  })

  it('renders the new Template details step without loading a Template', async () => {
    const html = await render('/admin/templates/new/details')
    expect(html).toContain('Details')
    expect(html).toContain('>Save<')
    expect(getTemplateForWizard).not.toHaveBeenCalled()
  })

  it.each([
    'details',
    'wrapper',
    'blocks/22222222-2222-4222-8222-222222222222',
  ])('renders %s for a known Template', async (step) => {
    getTemplateForWizard.mockResolvedValue(template)
    const html = await render(`/admin/templates/${ID}/${step}`)
    expect(html).toContain('Block 1 · Hero')
    expect(html).not.toContain('Page not found')
  })

  it('renders the Add your first Block step when there are no Blocks', async () => {
    getTemplateForWizard.mockResolvedValue({
      ...template,
      definition: { ...template.definition, blocks: [] },
    })
    const html = await render(`/admin/templates/${ID}/blocks`)
    expect(html).toContain('Add your first Block')
  })

  it('redirects /blocks to the first Block when Blocks exist', async () => {
    getTemplateForWizard.mockResolvedValue(template)
    expect(await load(`/admin/templates/${ID}/blocks`)).toBe(
      `/admin/templates/${ID}/blocks/22222222-2222-4222-8222-222222222222`,
    )
  })

  it('redirects the bare Template path to Details', async () => {
    getTemplateForWizard.mockResolvedValue(template)
    expect(await load(`/admin/templates/${ID}`)).toBe(
      `/admin/templates/${ID}/details`,
    )
  })

  it('gives not-found for an unknown UUID', async () => {
    getTemplateForWizard.mockResolvedValue(null)
    const html = await render(
      '/admin/templates/99999999-9999-4999-8999-999999999999/details',
    )
    expect(html).toContain('Page not found')
  })

  it('gives not-found for a malformed id', async () => {
    getTemplateForWizard.mockResolvedValue(null)
    const html = await render('/admin/templates/not-a-uuid/wrapper')
    expect(html).toContain('Page not found')
  })

  it('gives not-found for an unknown block id', async () => {
    getTemplateForWizard.mockResolvedValue(template)
    const html = await render(
      `/admin/templates/${ID}/blocks/99999999-9999-4999-8999-999999999999`,
    )
    expect(html).toContain('Page not found')
  })

  it('reloads the Template when it is reopened after a save', async () => {
    getTemplateForWizard.mockResolvedValueOnce(template)
    const router = createRouter({
      routeTree,
      history: createMemoryHistory({
        initialEntries: [`/admin/templates/${ID}/details`],
      }),
      defaultNotFoundComponent: NotFound,
    })
    await router.load()
    // No RouterProvider here, so move the history by hand and load the new location.
    router.history.push('/admin/templates/')
    await router.load()
    getTemplateForWizard.mockResolvedValue({ ...template, revision: 2 })
    router.history.push(`/admin/templates/${ID}/details`)
    await router.load()
    const wizard = router.state.matches.find((m) =>
      m.routeId.endsWith('/$templateId'),
    )
    expect(getTemplateForWizard).toHaveBeenCalledTimes(2)
    expect((wizard?.loaderData as { revision: number }).revision).toBe(2)
  })

  it('does not load the Template for a non-admin', async () => {
    getAdminAccess.mockResolvedValue('forbidden')
    const html = await render(`/admin/templates/${ID}/details`)
    expect(html).toContain('Page not found')
    expect(getTemplateForWizard).not.toHaveBeenCalled()
  })
})
