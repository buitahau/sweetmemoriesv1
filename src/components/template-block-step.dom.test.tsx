// @vitest-environment jsdom
import {
  Outlet,
  RouterProvider,
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
} from '@tanstack/react-router'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { TemplateBlockStep } from './template-block-step'
import { TemplateWizard } from './template-wizard'
import { validateTemplateDefinition } from '../server/templates/definition'
import type { TemplateBlock } from '../server/templates/definition'
import type { SaveFn } from '../lib/wizard-save'
import type { WizardTemplate } from '../server/templates/save'

const ID = '11111111-1111-4111-8111-111111111111'
const B1 = '22222222-2222-4222-8222-222222222222'
const B2 = '33333333-3333-4333-8333-333333333333'

const block = (
  id: string,
  position: number,
  name: string,
  type: TemplateBlock['type'],
): TemplateBlock => ({
  id,
  position,
  type,
  name,
  classes: '',
  css: '',
  compiledCss: '',
  script: '',
})

const created: WizardTemplate = {
  id: ID,
  name: 'Garden Party',
  description: '',
  status: 'draft',
  revision: 0,
  checkResult: null,
  definition: {
    version: 1,
    wrapper: { classes: '', css: '', compiledCss: '', script: '' },
    blocks: [block(B1, 0, 'Hero', 'text'), block(B2, 1, 'Gallery', 'gallery')],
  },
}

const fakeSave = () =>
  vi.fn<SaveFn>(async (input) => {
    const v = validateTemplateDefinition(input)
    if (!v.ok) return { ok: false, error: 'validation', errors: v.errors }
    return { ok: true, id: ID, revision: 1 }
  })

function setup(save: SaveFn, blockId = B2, template: WizardTemplate = created) {
  const root = createRootRoute()
  const layout = createRoute({
    getParentRoute: () => root,
    path: '/admin/templates/$templateId',
    component: () => (
      <TemplateWizard
        template={template}
        current={{ kind: 'block', blockId }}
        save={save}
      >
        <Outlet />
      </TemplateWizard>
    ),
  })
  const step = createRoute({
    getParentRoute: () => layout,
    path: 'blocks/$blockId',
    component: function Step() {
      return <TemplateBlockStep blockId={step.useParams().blockId} />
    },
  })
  const router = createRouter({
    routeTree: root.addChildren([layout.addChildren([step])]),
    history: createMemoryHistory({
      initialEntries: [`/admin/templates/${ID}/blocks/${blockId}`],
    }),
  })
  render(<RouterProvider router={router} />)
}

const type = (el: HTMLElement, value: string) =>
  fireEvent.change(el, { target: { value } })

afterEach(() => cleanup())

describe('TemplateBlockStep', () => {
  it('shows the type and only the current Block editor', async () => {
    setup(fakeSave())
    expect(
      await screen.findByRole('heading', { name: 'Block 2 · Gallery' }),
    ).toBeTruthy()
    expect(document.querySelectorAll('[data-block-editor]')).toHaveLength(1)
    expect(screen.getAllByLabelText('Name')).toHaveLength(1)
    expect((screen.getByLabelText('Name') as HTMLInputElement).value).toBe(
      'Gallery',
    )
  })

  it('edits Block 2 and leaves Block 1 unchanged; the name shows in the indicator', async () => {
    const save = fakeSave()
    setup(save)
    type(await screen.findByLabelText('Name'), 'Moments')
    type(screen.getByLabelText('Classes'), 'rounded')
    type(screen.getByLabelText('CSS'), 'p { margin: 0 }')
    type(screen.getByLabelText('Script'), 'root.dataset.ready = "1"')
    expect(screen.getByText('Block 2 · Moments')).toBeTruthy()
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))
    await vi.waitFor(() => expect(save).toHaveBeenCalled())
    const [b1, b2] = save.mock.calls[0][0].definition.blocks
    expect(b1).toEqual(created.definition.blocks[0])
    expect(b2).toMatchObject({
      name: 'Moments',
      classes: 'rounded',
      css: 'p { margin: 0 }',
      script: 'root.dataset.ready = "1"',
    })
  })

  it('shows server errors on the matching fields of this Block', async () => {
    setup(fakeSave())
    type(await screen.findByLabelText('Name'), '')
    type(screen.getByLabelText('Classes'), 'bad<class>')
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(await screen.findByText('Name is required')).toBeTruthy()
    expect(screen.getByText(/Classes may contain only letters/)).toBeTruthy()
    expect(screen.getByLabelText('Name').getAttribute('aria-invalid')).toBe(
      'true',
    )
  })

  it('warns when CSS is over 20 KB', async () => {
    setup(fakeSave())
    type(await screen.findByLabelText('CSS'), 'a'.repeat(20481))
    expect(screen.getByText('Over the 20 KB limit')).toBeTruthy()
  })

  it('shows server errors under the CSS and Script fields', async () => {
    const save = vi.fn<SaveFn>(async () => ({
      ok: false,
      error: 'validation',
      errors: {
        'blocks.1.css': 'CSS is not allowed here',
        'blocks.1.script': 'Script is not allowed here',
      },
    }))
    setup(save)
    await screen.findByLabelText('CSS')
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(await screen.findByText('CSS is not allowed here')).toBeTruthy()
    expect(screen.getByText('Script is not allowed here')).toBeTruthy()
    expect(screen.getByLabelText('CSS').getAttribute('aria-invalid')).toBe(
      'true',
    )
    expect(screen.getByLabelText('Script').getAttribute('aria-invalid')).toBe(
      'true',
    )
  })

  it.each(['in_review', 'approved'] as const)(
    'makes all four fields read-only when the Template is %s',
    async (status) => {
      setup(fakeSave(), B2, { ...created, status })
      await screen.findByRole('navigation', { name: 'Template steps' })
      for (const label of ['Name', 'Classes', 'CSS', 'Script']) {
        const el = screen.getByLabelText(label) as
          HTMLInputElement | HTMLTextAreaElement
        expect(el.readOnly).toBe(true)
      }
    },
  )

  it('renders nothing for an unknown block id', async () => {
    setup(fakeSave(), '44444444-4444-4444-8444-444444444444')
    await screen.findByRole('navigation', { name: 'Template steps' })
    expect(document.querySelectorAll('[data-block-editor]')).toHaveLength(0)
  })
})
