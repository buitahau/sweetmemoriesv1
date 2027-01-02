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
import { byteCounter } from './template-fields'
import { TemplateWrapperStep } from './template-wrapper-step'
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

function setup(save: SaveFn) {
  const root = createRootRoute()
  const layout = createRoute({
    getParentRoute: () => root,
    path: '/admin/templates/$templateId',
    component: () => (
      <TemplateWizard
        template={created}
        current={{ kind: 'wrapper' }}
        save={save}
      >
        <Outlet />
      </TemplateWizard>
    ),
  })
  const wrapper = createRoute({
    getParentRoute: () => layout,
    path: 'wrapper',
    component: TemplateWrapperStep,
  })
  const router = createRouter({
    routeTree: root.addChildren([layout.addChildren([wrapper])]),
    history: createMemoryHistory({
      initialEntries: [`/admin/templates/${ID}/wrapper`],
    }),
  })
  render(<RouterProvider router={router} />)
  return router
}

const type = (el: HTMLElement, value: string) =>
  fireEvent.change(el, { target: { value } })

afterEach(() => cleanup())

describe('byteCounter', () => {
  it('counts UTF-8 bytes, not characters', () => {
    expect(byteCounter('é', 20480).text).toBe('0 KB / 20 KB')
    expect(byteCounter('x'.repeat(1536), 20480).text).toBe('1.5 KB / 20 KB')
  })
  it('is over only past the limit', () => {
    expect(byteCounter('a'.repeat(20480), 20480).over).toBe(false)
    expect(byteCounter('a'.repeat(20481), 20480).over).toBe(true)
    expect(byteCounter('é'.repeat(10241), 20480).over).toBe(true)
  })
})

describe('TemplateWrapperStep', () => {
  it('shows the class hint and counters', async () => {
    setup(fakeSave())
    await screen.findByLabelText('Classes')
    expect(screen.getByText(/Letters, digits and/)).toBeTruthy()
    expect(screen.getAllByText('0 KB / 20 KB')).toHaveLength(2)
  })

  it('saves classes, css and script as typed (mocked round trip)', async () => {
    const save = fakeSave()
    setup(save)
    type(await screen.findByLabelText('Classes'), 'page cream')
    type(screen.getByLabelText('CSS'), 'h2 { color: rebeccapurple }')
    type(screen.getByLabelText('Script'), 'console.log(1)')
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))
    await waitFor(() => expect(save).toHaveBeenCalled())
    expect(save.mock.calls[0][0].definition.wrapper).toMatchObject({
      classes: 'page cream',
      css: 'h2 { color: rebeccapurple }',
      script: 'console.log(1)',
    })
    expect(
      ((await screen.findByLabelText('CSS')) as HTMLTextAreaElement).value,
    ).toBe('h2 { color: rebeccapurple }')
  })

  it('warns at 20 KB plus 1 byte and shows the server error on the field', async () => {
    const save = fakeSave()
    setup(save)
    const css = await screen.findByLabelText('CSS')
    type(css, 'a'.repeat(20480))
    expect(screen.queryByText('Over the 20 KB limit')).toBeNull()
    type(css, 'a'.repeat(20481))
    expect(screen.getByText('Over the 20 KB limit')).toBeTruthy()
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(await screen.findByText('CSS must be 20 KB or less')).toBeTruthy()
    expect(css.getAttribute('aria-invalid')).toBe('true')
  })

  it('shows a server class error on the classes field', async () => {
    setup(fakeSave())
    const classes = await screen.findByLabelText('Classes')
    type(classes, 'bad<class>')
    await userEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(
      await screen.findByText(/Classes may contain only letters/),
    ).toBeTruthy()
    expect(classes.getAttribute('aria-invalid')).toBe('true')
  })
})
