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
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { TemplateBlockStep } from './template-block-step'
import { TemplateWizard } from './template-wizard'
import { parseStep } from '../lib/wizard-steps'
import type { TemplateBlock } from '../server/templates/definition'
import type { SaveFn } from '../lib/wizard-save'
import type { WizardTemplate } from '../server/templates/save'

const ID = '11111111-1111-4111-8111-111111111111'
const uid = (n: number) =>
  `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`

const block = (n: number, name: string): TemplateBlock => ({
  id: uid(n),
  position: n - 1,
  type: 'text',
  name,
  classes: '',
  css: '',
  compiledCss: '',
  script: '',
})

const tpl = (
  blocks: TemplateBlock[],
  status: WizardTemplate['status'] = 'draft',
): WizardTemplate => ({
  id: ID,
  name: 'Garden Party',
  description: '',
  status,
  revision: 1,
  checkResult: null,
  definition: {
    version: 1,
    wrapper: { classes: '', css: '', compiledCss: '', script: '' },
    blocks,
  },
})

function setup(save: SaveFn, template: WizardTemplate, path: string) {
  const root = createRootRoute()
  const layout = createRoute({
    getParentRoute: () => root,
    path: '/admin/templates/$templateId',
    component: function Layout() {
      const pathname = router.state.location.pathname
      return (
        <TemplateWizard
          template={template}
          current={parseStep(pathname) ?? { kind: 'details' }}
          save={save}
        >
          <Outlet />
        </TemplateWizard>
      )
    },
  })
  const step = createRoute({
    getParentRoute: () => layout,
    path: 'blocks/$blockId',
    component: function Step() {
      return <TemplateBlockStep blockId={step.useParams().blockId} />
    },
  })
  const empty = createRoute({
    getParentRoute: () => layout,
    path: 'blocks',
    component: () => <h1>Add your first Block</h1>,
  })
  const router = createRouter({
    routeTree: root.addChildren([layout.addChildren([step, empty])]),
    history: createMemoryHistory({ initialEntries: [path] }),
  })
  render(<RouterProvider router={router} />)
  return router
}

const ok: SaveFn = async () => ({ ok: true, id: ID, revision: 2 })
const blockPath = (n: number) => `/admin/templates/${ID}/blocks/${uid(n)}`
const btn = (name: string) => screen.getByRole('button', { name })

afterEach(() => cleanup())

describe('add, remove and reorder Blocks', () => {
  it('Add Block picks, saves once with the new Block last and opens its step', async () => {
    const save = vi.fn<SaveFn>(ok)
    const router = setup(save, tpl([block(1, 'Hero')]), blockPath(1))
    await userEvent.click(
      await screen.findByRole('button', { name: 'Add Block' }),
    )
    await userEvent.click(screen.getByRole('button', { name: /^Gallery/ }))
    await waitFor(() => expect(save).toHaveBeenCalledOnce())
    const sent = save.mock.calls[0][0].definition.blocks
    expect(sent.map((b) => [b.name, b.position])).toEqual([
      ['Hero', 0],
      ['Gallery', 1],
    ])
    await waitFor(() =>
      expect(router.state.location.pathname).toBe(
        `/admin/templates/${ID}/blocks/${sent[1].id}`,
      ),
    )
    expect(
      await screen.findByRole('heading', { name: 'Block 2 · Gallery' }),
    ).toBeTruthy()
  })

  it('the picker Cancel makes no call', async () => {
    const save = vi.fn<SaveFn>(ok)
    setup(save, tpl([block(1, 'Hero')]), blockPath(1))
    await userEvent.click(
      await screen.findByRole('button', { name: 'Add Block' }),
    )
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(save).not.toHaveBeenCalled()
  })

  it('Add Block is disabled at 20 Blocks with the limit text', async () => {
    const blocks = Array.from({ length: 20 }, (_, i) =>
      block(i + 1, `B${i + 1}`),
    )
    setup(vi.fn<SaveFn>(ok), tpl(blocks), blockPath(1))
    const add = await screen.findByRole('button', { name: 'Add Block' })
    expect((add as HTMLButtonElement).disabled).toBe(true)
    expect(screen.getByText('A template can have up to 20 blocks')).toBeTruthy()
  })

  it('Move up saves once with the new order and positions; the URL keeps the Block id', async () => {
    const save = vi.fn<SaveFn>(ok)
    const router = setup(
      save,
      tpl([block(1, 'Hero'), block(2, 'Text'), block(3, 'Gallery')]),
      blockPath(3),
    )
    await userEvent.click(
      await screen.findByRole('button', { name: 'Move up' }),
    )
    await waitFor(() => expect(save).toHaveBeenCalledOnce())
    expect(
      save.mock.calls[0][0].definition.blocks.map((b) => [b.name, b.position]),
    ).toEqual([
      ['Hero', 0],
      ['Gallery', 1],
      ['Text', 2],
    ])
    expect(router.state.location.pathname).toBe(blockPath(3))
    expect(
      await screen.findByRole('heading', { name: 'Block 2 · Text' }),
    ).toBeTruthy()
  })

  it('Move up is disabled on the first Block and Move down on the last', async () => {
    setup(
      vi.fn<SaveFn>(ok),
      tpl([block(1, 'Hero'), block(2, 'Text')]),
      blockPath(1),
    )
    await screen.findByRole('button', { name: 'Move up' })
    expect((btn('Move up') as HTMLButtonElement).disabled).toBe(true)
    expect((btn('Move down') as HTMLButtonElement).disabled).toBe(false)
  })

  it('Move down saves once', async () => {
    const save = vi.fn<SaveFn>(ok)
    setup(save, tpl([block(1, 'Hero'), block(2, 'Text')]), blockPath(1))
    await userEvent.click(
      await screen.findByRole('button', { name: 'Move down' }),
    )
    await waitFor(() => expect(save).toHaveBeenCalledOnce())
    expect(save.mock.calls[0][0].definition.blocks.map((b) => b.name)).toEqual([
      'Text',
      'Hero',
    ])
  })

  it('cancelling a removal makes no call', async () => {
    const save = vi.fn<SaveFn>(ok)
    setup(save, tpl([block(1, 'Hero'), block(2, 'Text')]), blockPath(2))
    await userEvent.click(
      await screen.findByRole('button', { name: 'Remove Block' }),
    )
    const dialog = screen.getByRole('alertdialog')
    await userEvent.click(
      within(dialog).getByRole('button', { name: 'Cancel' }),
    )
    expect(save).not.toHaveBeenCalled()
    expect(screen.queryByRole('alertdialog')).toBeNull()
    expect(screen.getByRole('heading', { name: 'Block 2 · Text' })).toBeTruthy()
  })

  it('confirming a removal saves once and opens the neighbouring Block', async () => {
    const save = vi.fn<SaveFn>(ok)
    const router = setup(
      save,
      tpl([block(1, 'Hero'), block(2, 'Text')]),
      blockPath(2),
    )
    await userEvent.click(
      await screen.findByRole('button', { name: 'Remove Block' }),
    )
    await userEvent.click(
      within(screen.getByRole('alertdialog')).getByRole('button', {
        name: 'Remove',
      }),
    )
    await waitFor(() => expect(save).toHaveBeenCalledOnce())
    expect(
      save.mock.calls[0][0].definition.blocks.map((b) => [b.name, b.position]),
    ).toEqual([['Hero', 0]])
    await waitFor(() =>
      expect(router.state.location.pathname).toBe(blockPath(1)),
    )
  })

  it('removing the last Block goes to the "Add your first Block" step', async () => {
    const save = vi.fn<SaveFn>(ok)
    const router = setup(save, tpl([block(1, 'Hero')]), blockPath(1))
    await userEvent.click(
      await screen.findByRole('button', { name: 'Remove Block' }),
    )
    await userEvent.click(
      within(screen.getByRole('alertdialog')).getByRole('button', {
        name: 'Remove',
      }),
    )
    await waitFor(() =>
      expect(router.state.location.pathname).toBe(
        `/admin/templates/${ID}/blocks`,
      ),
    )
    expect(
      await screen.findByRole('heading', { name: 'Add your first Block' }),
    ).toBeTruthy()
    expect((btn('Next') as HTMLButtonElement).disabled).toBe(true)
    expect(
      screen.queryByRole('button', { name: 'Submit for review' }),
    ).toBeNull()
    expect(screen.queryByRole('button', { name: 'Remove Block' })).toBeNull()
    expect((btn('Add Block') as HTMLButtonElement).disabled).toBe(false)
  })

  it('a conflict keeps the screen as stored and offers Reload', async () => {
    const save = vi.fn<SaveFn>(async () => ({ ok: false, error: 'conflict' }))
    const router = setup(
      save,
      tpl([block(1, 'Hero'), block(2, 'Text')]),
      blockPath(2),
    )
    await userEvent.click(
      await screen.findByRole('button', { name: 'Move up' }),
    )
    expect(
      await screen.findByText(/This template was changed elsewhere/),
    ).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Reload' })).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'Block 2 · Text' })).toBeTruthy()
    expect(router.state.location.pathname).toBe(blockPath(2))
  })

  it('keeps text typed while a structural save is pending', async () => {
    let release: (r: Awaited<ReturnType<SaveFn>>) => void = () => {}
    const save = vi.fn<SaveFn>(
      () => new Promise((resolve) => (release = resolve)),
    )
    setup(save, tpl([block(1, 'Hero'), block(2, 'Text')]), blockPath(2))
    await userEvent.click(
      await screen.findByRole('button', { name: 'Move up' }),
    )
    await waitFor(() => expect(save).toHaveBeenCalledOnce())
    const name = screen.getByLabelText('Name') as HTMLInputElement
    await userEvent.type(name, ' extra')
    release({ ok: true, id: ID, revision: 2 })
    await waitFor(() =>
      expect(
        screen.getByRole('heading', { name: 'Block 1 · Text' }),
      ).toBeTruthy(),
    )
    expect((screen.getByLabelText('Name') as HTMLInputElement).value).toBe(
      'Text extra',
    )
  })

  it('keeps text typed while a failing structural save is pending', async () => {
    let release: (r: Awaited<ReturnType<SaveFn>>) => void = () => {}
    const save = vi.fn<SaveFn>(
      () => new Promise((resolve) => (release = resolve)),
    )
    setup(save, tpl([block(1, 'Hero'), block(2, 'Text')]), blockPath(2))
    await userEvent.click(
      await screen.findByRole('button', { name: 'Move up' }),
    )
    await waitFor(() => expect(save).toHaveBeenCalledOnce())
    await userEvent.type(screen.getByLabelText('Name'), '!')
    release({ ok: false, error: 'conflict' })
    await screen.findByText(/This template was changed elsewhere/)
    expect((screen.getByLabelText('Name') as HTMLInputElement).value).toBe(
      'Text!',
    )
  })

  it('a validation failure after a move shows no error on another Block', async () => {
    // After the move the sent order is [Text, Hero]; an error at blocks.0 would land on Text.
    const save = vi.fn<SaveFn>(async () => ({
      ok: false,
      error: 'validation',
      errors: { 'blocks.0.css': 'CSS is invalid' },
    }))
    setup(save, tpl([block(1, 'Hero'), block(2, 'Text')]), blockPath(2))
    await userEvent.click(
      await screen.findByRole('button', { name: 'Move up' }),
    )
    await waitFor(() => expect(save).toHaveBeenCalledOnce())
    await screen.findByRole('alert')
    expect(screen.queryByText('CSS is invalid')).toBeNull()
    expect(screen.getByRole('heading', { name: 'Block 2 · Text' })).toBeTruthy()
  })

  it('offers no block tools on a read-only Template', async () => {
    setup(vi.fn<SaveFn>(ok), tpl([block(1, 'Hero')], 'in_review'), blockPath(1))
    await screen.findByRole('heading', { name: 'Block 1 · Text' })
    expect(screen.queryByRole('button', { name: 'Add Block' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Remove Block' })).toBeNull()
  })
})
