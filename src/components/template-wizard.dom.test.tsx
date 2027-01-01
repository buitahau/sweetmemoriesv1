// @vitest-environment jsdom
import {
  Outlet,
  RouterProvider,
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
} from '@tanstack/react-router'
import { act, cleanup, render, screen, waitFor } from '@testing-library/react'
import { useEffect } from 'react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { TemplateWizard, useWizard } from './template-wizard'
import type { SaveFn } from '../lib/wizard-save'
import type { WizardTemplate } from '../server/templates/save'

const ID = '11111111-1111-4111-8111-111111111111'
const def = {
  version: 1 as const,
  wrapper: { classes: '', css: '', compiledCss: '', script: '' },
  blocks: [],
}
const tpl = (over: Partial<WizardTemplate> = {}): WizardTemplate => ({
  id: ID,
  name: 'Garden Party',
  description: '',
  status: 'draft',
  revision: 1,
  checkResult: null,
  definition: def,
  ...over,
})

const wizardRef: { updateDraft: ReturnType<typeof useWizard>['updateDraft'] } =
  {
    updateDraft: () => {},
  }
const updateDraftRef: typeof wizardRef.updateDraft = (p) =>
  wizardRef.updateDraft(p)
function Probe() {
  const w = useWizard()
  useEffect(() => {
    wizardRef.updateDraft = w.updateDraft
  })
  return <p data-testid="name">{w.state.draft.name}</p>
}

/** Mirrors the real routes: `/new/details` mounts its own wizard, `/$templateId/*` shares one layout. */
function setup(opts: {
  path: string
  template: WizardTemplate | null
  save: SaveFn
}) {
  const root = createRootRoute()
  const newDetails = createRoute({
    getParentRoute: () => root,
    path: '/admin/templates/new/details',
    component: () => (
      <TemplateWizard
        template={null}
        current={{ kind: 'details' }}
        save={opts.save}
      >
        <Probe />
      </TemplateWizard>
    ),
  })
  const layout = createRoute({
    getParentRoute: () => root,
    path: '/admin/templates/$templateId',
    component: () => (
      <TemplateWizard
        template={opts.template ?? tpl()}
        current={{ kind: 'details' }}
        save={opts.save}
      >
        <Outlet />
      </TemplateWizard>
    ),
  })
  const page = (name: string) =>
    createRoute({
      getParentRoute: () => layout,
      path: name,
      component: Probe,
    })
  const router = createRouter({
    routeTree: root.addChildren([
      newDetails,
      layout.addChildren([page('details'), page('wrapper')]),
    ]),
    history: createMemoryHistory({ initialEntries: [opts.path] }),
  })
  render(<RouterProvider router={router} />)
  return router
}

beforeEach(() => {})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe('TemplateWizard', () => {
  it('Next on new creates, navigates to wrapper and keeps "Saved"', async () => {
    const save = vi.fn<SaveFn>(async () => ({ ok: true, id: ID, revision: 0 }))
    const router = setup({
      path: '/admin/templates/new/details',
      template: null,
      save,
    })
    await userEvent.click(await screen.findByRole('button', { name: 'Next' }))
    await waitFor(() =>
      expect(router.state.location.pathname).toBe(
        `/admin/templates/${ID}/wrapper`,
      ),
    )
    expect(save).toHaveBeenCalledOnce()
    expect(await screen.findByText('Saved')).toBeTruthy()
  })

  it('Save on new redirects to details and shows "Saved"', async () => {
    const save = vi.fn<SaveFn>(async () => ({ ok: true, id: ID, revision: 0 }))
    const router = setup({
      path: '/admin/templates/new/details',
      template: null,
      save,
    })
    await userEvent.click(await screen.findByRole('button', { name: 'Save' }))
    await waitFor(() =>
      expect(router.state.location.pathname).toBe(
        `/admin/templates/${ID}/details`,
      ),
    )
    expect(await screen.findByText('Saved')).toBeTruthy()
  })

  it('sends the latest revision on the second save', async () => {
    const save = vi
      .fn<SaveFn>()
      .mockResolvedValueOnce({ ok: true, id: ID, revision: 2 })
      .mockResolvedValueOnce({ ok: true, id: ID, revision: 3 })
    setup({ path: `/admin/templates/${ID}/details`, template: tpl(), save })
    await screen.findByTestId('name')
    const saveBtn = screen.getByRole('button', { name: 'Save' })
    act(() => updateDraftRef({ name: 'One' }))
    await userEvent.click(saveBtn)
    await screen.findByText('Saved')
    act(() => updateDraftRef({ name: 'Two' }))
    await userEvent.click(saveBtn)
    await waitFor(() => expect(save).toHaveBeenCalledTimes(2))
    expect(save.mock.calls[0][0]).toMatchObject({
      expectedRevision: 1,
      name: 'One',
    })
    expect(save.mock.calls[1][0]).toMatchObject({
      expectedRevision: 2,
      name: 'Two',
    })
  })

  it('keeps an edit typed while a save is in flight', async () => {
    let finish!: () => void
    const save = vi.fn<SaveFn>(
      () =>
        new Promise((res) => {
          finish = () => res({ ok: true, id: ID, revision: 2 })
        }),
    )
    setup({ path: `/admin/templates/${ID}/details`, template: tpl(), save })
    await screen.findByTestId('name')
    act(() => updateDraftRef({ name: 'Sent' }))
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))
    act(() => updateDraftRef({ name: 'Sent plus more' }))
    await act(async () => finish())
    await screen.findByText('Saved')
    expect(screen.getByTestId('name').textContent).toBe('Sent plus more')
  })

  it('step links are plain text on a new Template and use the router when it exists', async () => {
    const save = vi.fn<SaveFn>()
    setup({ path: '/admin/templates/new/details', template: null, save })
    await screen.findByRole('navigation', { name: 'Template steps' })
    expect(screen.queryAllByRole('link')).toHaveLength(0)
    cleanup()

    const router = setup({
      path: `/admin/templates/${ID}/details`,
      template: tpl(),
      save,
    })
    await userEvent.click(await screen.findByRole('link', { name: 'Wrapper' }))
    await waitFor(() =>
      expect(router.state.location.pathname).toBe(
        `/admin/templates/${ID}/wrapper`,
      ),
    )
    // Clean draft: no save, and no page reload (the wizard state survived).
    expect(save).not.toHaveBeenCalled()
  })

  it('saves a dirty draft before a step link navigates', async () => {
    const save = vi.fn<SaveFn>(async () => ({ ok: true, id: ID, revision: 2 }))
    const router = setup({
      path: `/admin/templates/${ID}/details`,
      template: tpl(),
      save,
    })
    await screen.findByTestId('name')
    act(() => updateDraftRef({ name: 'Changed' }))
    await userEvent.click(screen.getByRole('link', { name: 'Wrapper' }))
    await waitFor(() =>
      expect(router.state.location.pathname).toBe(
        `/admin/templates/${ID}/wrapper`,
      ),
    )
    expect(save).toHaveBeenCalledOnce()
  })

  describe('unsaved-changes warning', () => {
    const start = async () => {
      const router = setup({
        path: `/admin/templates/${ID}/details`,
        template: tpl(),
        save: vi.fn<SaveFn>(),
      })
      await screen.findByTestId('name')
      act(() => updateDraftRef({ name: 'Unsaved' }))
      await act(async () => {
        void router.navigate({ to: '/admin/templates/new/details' })
      })
      await screen.findByRole('alertdialog')
      return router
    }

    it('warns and Stay keeps the Admin on the page', async () => {
      const router = await start()
      expect(router.state.location.pathname).toBe(
        `/admin/templates/${ID}/details`,
      )
      await userEvent.click(screen.getByRole('button', { name: 'Stay' }))
      await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
      expect(router.state.location.pathname).toBe(
        `/admin/templates/${ID}/details`,
      )
    })

    it('Escape chooses Stay', async () => {
      const router = await start()
      const dialog = screen.getByRole('alertdialog')
      act(() => {
        dialog.dispatchEvent(new Event('cancel', { cancelable: true }))
      })
      await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
      expect(router.state.location.pathname).toBe(
        `/admin/templates/${ID}/details`,
      )
    })

    it('disables Back, Next and Save while the dialog is open', async () => {
      await start()
      for (const name of ['Back', 'Next', 'Save']) {
        expect(
          (screen.getByRole('button', { name }) as HTMLButtonElement).disabled,
        ).toBe(true)
      }
    })

    it('Leave completes the navigation', async () => {
      const router = await start()
      await userEvent.click(
        screen.getByRole('button', { name: 'Leave without saving' }),
      )
      await waitFor(() =>
        expect(router.state.location.pathname).toBe(
          '/admin/templates/new/details',
        ),
      )
    })
  })

  it('does not block when read-only', async () => {
    const router = setup({
      path: `/admin/templates/${ID}/details`,
      template: tpl({ status: 'in_review' }),
      save: vi.fn<SaveFn>(),
    })
    await screen.findByTestId('name')
    act(() => updateDraftRef({ name: 'Ignored' }))
    expect(screen.getByTestId('name').textContent).toBe('Garden Party')
    await act(async () => {
      await router.navigate({ to: '/admin/templates/new/details' })
    })
    expect(router.state.location.pathname).toBe('/admin/templates/new/details')
  })

  it('does not block once the edits are saved', async () => {
    const save = vi.fn<SaveFn>(async () => ({ ok: true, id: ID, revision: 2 }))
    const router = setup({
      path: `/admin/templates/${ID}/details`,
      template: tpl(),
      save,
    })
    await screen.findByTestId('name')
    act(() => updateDraftRef({ name: 'Changed' }))
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))
    await screen.findByText('Saved')
    await act(async () => {
      await router.navigate({ to: '/admin/templates/new/details' })
    })
    expect(router.state.location.pathname).toBe('/admin/templates/new/details')
  })

  it('locks Save after not_found', async () => {
    const save = vi.fn<SaveFn>(async () => ({ ok: false, error: 'not_found' }))
    setup({ path: `/admin/templates/${ID}/details`, template: tpl(), save })
    await screen.findByTestId('name')
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))
    await screen.findByText('This template no longer exists')
    expect(
      (screen.getByRole('button', { name: 'Save' }) as HTMLButtonElement)
        .disabled,
    ).toBe(true)
  })
})
