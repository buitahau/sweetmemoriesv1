// @vitest-environment jsdom
import {
  Outlet,
  RouterProvider,
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
} from '@tanstack/react-router'
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { TemplateDetailsStep, counterText } from './template-details-step'
import { TemplateWizard } from './template-wizard'
import { validateTemplateDefinition } from '../server/templates/definition'
import type { SaveFn } from '../lib/wizard-save'
import type { WizardTemplate } from '../server/templates/save'

const ID = '11111111-1111-4111-8111-111111111111'
const def = {
  version: 1 as const,
  wrapper: { classes: '', css: '', compiledCss: '', script: '' },
  blocks: [],
}

/** Mocked server: real validation, then a created Template. */
const fakeSave = () =>
  vi.fn<SaveFn>(async (input) => {
    const v = validateTemplateDefinition(input)
    if (!v.ok) return { ok: false, error: 'validation', errors: v.errors }
    return { ok: true, id: ID, revision: 0 }
  })

const created: WizardTemplate = {
  id: ID,
  name: 'Garden Party',
  description: '',
  status: 'draft',
  revision: 0,
  checkResult: null,
  definition: def,
}

function setup(save: SaveFn, template: WizardTemplate | null = null) {
  const root = createRootRoute()
  const newDetails = createRoute({
    getParentRoute: () => root,
    path: '/admin/templates/new/details',
    component: () => (
      <TemplateWizard template={null} current={{ kind: 'details' }} save={save}>
        <TemplateDetailsStep />
      </TemplateWizard>
    ),
  })
  const layout = createRoute({
    getParentRoute: () => root,
    path: '/admin/templates/$templateId',
    component: () => (
      <TemplateWizard
        template={template ?? created}
        current={{ kind: 'details' }}
        save={save}
      >
        <Outlet />
      </TemplateWizard>
    ),
  })
  const details = createRoute({
    getParentRoute: () => layout,
    path: 'details',
    component: TemplateDetailsStep,
  })
  const router = createRouter({
    routeTree: root.addChildren([newDetails, layout.addChildren([details])]),
    history: createMemoryHistory({
      initialEntries: [
        template
          ? `/admin/templates/${ID}/details`
          : '/admin/templates/new/details',
      ],
    }),
  })
  render(<RouterProvider router={router} />)
  return router
}

const type = (el: HTMLElement, value: string) =>
  fireEvent.change(el, { target: { value } })

afterEach(() => cleanup())

describe('counterText', () => {
  it('shows length over the limit', () => {
    expect(counterText('abc', 80)).toBe('3 / 80')
  })
})

describe('TemplateDetailsStep', () => {
  it('shows counters that follow typing', async () => {
    setup(fakeSave())
    const name = await screen.findByLabelText('Name')
    expect(screen.getByText('0 / 80')).toBeTruthy()
    expect(screen.getByText('0 / 500')).toBeTruthy()
    await userEvent.type(name, 'Garden')
    expect(screen.getByText('6 / 80')).toBeTruthy()
  })

  it('shows "Name is required" for an empty name on Save', async () => {
    const save = fakeSave()
    setup(save)
    await userEvent.click(await screen.findByRole('button', { name: 'Save' }))
    expect(
      (await screen.findByText('Name is required')).getAttribute('role'),
    ).toBe('alert')
    expect(screen.getByLabelText('Name').getAttribute('aria-invalid')).toBe(
      'true',
    )
  })

  it('shows "Name is required" on Next and does not navigate', async () => {
    const router = setup(fakeSave())
    await userEvent.click(await screen.findByRole('button', { name: 'Next' }))
    expect(await screen.findByText('Name is required')).toBeTruthy()
    expect(router.state.location.pathname).toBe('/admin/templates/new/details')
  })

  it('rejects an 81-character name and accepts 80', async () => {
    const save = fakeSave()
    const router = setup(save)
    const name = await screen.findByLabelText('Name')
    type(name, 'a'.repeat(81))
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(
      await screen.findByText('Name must be 80 characters or fewer'),
    ).toBeTruthy()
    expect(router.state.location.pathname).toBe('/admin/templates/new/details')
    type(name, 'a'.repeat(80))
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() =>
      expect(router.state.location.pathname).toBe(
        `/admin/templates/${ID}/details`,
      ),
    )
  })

  it('rejects a 501-character description and accepts 500', async () => {
    const save = fakeSave()
    const router = setup(save)
    type(await screen.findByLabelText('Name'), 'Garden Party')
    const desc = screen.getByLabelText('Description')
    type(desc, 'd'.repeat(501))
    expect(screen.getByText('501 / 500')).toBeTruthy()
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(
      await screen.findByText('Description must be 500 characters or fewer'),
    ).toBeTruthy()
    expect(router.state.location.pathname).toBe('/admin/templates/new/details')
    type(desc, 'd'.repeat(500))
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() =>
      expect(router.state.location.pathname).toBe(
        `/admin/templates/${ID}/details`,
      ),
    )
  })

  it('first save replaces new with the id in the URL and shows Saved', async () => {
    const save = fakeSave()
    const router = setup(save)
    type(await screen.findByLabelText('Name'), 'Garden Party')
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() =>
      expect(router.state.location.pathname).toBe(
        `/admin/templates/${ID}/details`,
      ),
    )
    expect(save).toHaveBeenCalledOnce()
    expect(save.mock.calls[0][0]).toMatchObject({
      name: 'Garden Party',
      description: '',
    })
    expect(await screen.findByText('Saved')).toBeTruthy()
  })

  it('is read-only for a Template in review', async () => {
    setup(fakeSave(), {
      id: ID,
      name: 'Garden Party',
      description: '',
      status: 'in_review',
      revision: 2,
      checkResult: null,
      definition: def,
    })
    const name = (await screen.findByLabelText('Name')) as HTMLInputElement
    expect(name.readOnly).toBe(true)
    expect(name.value).toBe('Garden Party')
  })
})
