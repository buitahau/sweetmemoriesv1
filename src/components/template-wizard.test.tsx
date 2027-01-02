import { renderToString } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { ActionBar, StepIndicator, WizardMessage } from './template-wizard'
import { buildSteps } from '../lib/wizard-steps'
import {
  CONFLICT_MESSAGE,
  NOT_EDITABLE_MESSAGE,
  initialState,
} from '../lib/wizard-save'

const steps = buildSteps([
  { id: 'b1', name: 'Hero' },
  { id: 'b2', name: 'Gallery' },
])
const noop = () => {}
const bar = (index: number, readOnly = false) =>
  renderToString(
    <ActionBar
      steps={steps}
      index={index}
      readOnly={readOnly}
      onBack={noop}
      onNext={noop}
      onSave={noop}
    />,
  )

describe('StepIndicator', () => {
  it('lists the steps and marks the current one', () => {
    const html = renderToString(
      <StepIndicator steps={steps} index={2} templateId="t1" />,
    )
    expect(html).toContain('Block 1 · Hero')
    expect(html).toContain('Block 2 · Gallery')
    expect(html).toMatch(/aria-current="step"[^>]*>Block 1 · Hero/)
  })

  it('shows plain text, no links, while the Template has no id', () => {
    const html = renderToString(
      <StepIndicator steps={steps} index={0} templateId={null} />,
    )
    expect(html).not.toContain('<a ')
    expect(html).toContain('Details')
  })

  it('keeps markup in a Block name literal', () => {
    const html = renderToString(
      <StepIndicator
        steps={buildSteps([{ id: 'b', name: '<img src=x>' }])}
        index={0}
        templateId="t1"
      />,
    )
    expect(html).not.toContain('<img')
  })
})

describe('ActionBar', () => {
  it('has Back, Next and Save on every step', () => {
    for (let i = 0; i < steps.length; i++) {
      const html = bar(i)
      expect(html).toContain('>Back<')
      expect(html).toContain('>Next<')
      expect(html).toContain('>Save<')
    }
  })

  it('disables Back on Details', () => {
    expect(bar(0)).toMatch(/<button[^>]*?disabled=""[^>]*>Back</)
    expect(bar(1)).not.toMatch(/<button[^>]*?disabled=""[^>]*>Back</)
  })

  it('disables Next with the last-step note on the last step', () => {
    const html = bar(3)
    expect(html).toMatch(/<button[^>]*?disabled=""[^>]*>Next</)
    expect(html).toContain('This is the last step')
    expect(bar(2)).not.toContain('This is the last step')
  })

  it('shows Submit for review only on the last Block step', () => {
    expect(bar(3)).toContain('Submit for review')
    for (const i of [0, 1, 2]) expect(bar(i)).not.toContain('Submit for review')
    expect(bar(3, true)).not.toContain('Submit for review')
  })

  it('disables Save but not Back or Next when read-only', () => {
    const html = bar(1, true)
    expect(html).toMatch(/<button[^>]*?disabled=""[^>]*>Save</)
    expect(html).not.toMatch(/<button[^>]*?disabled=""[^>]*>Back</)
    expect(html).not.toMatch(/<button[^>]*?disabled=""[^>]*>Next</)
  })
})

describe('WizardMessage', () => {
  const base = initialState(null)
  it('shows the conflict message with Reload', () => {
    const html = renderToString(
      <WizardMessage
        state={{
          ...base,
          message: { kind: 'error', text: CONFLICT_MESSAGE },
          needsReload: true,
        }}
        onReload={noop}
      />,
    )
    expect(html).toContain(CONFLICT_MESSAGE)
    expect(html).toContain('>Reload<')
  })

  it('shows the in-review message with Reload', () => {
    const html = renderToString(
      <WizardMessage
        state={{
          ...base,
          message: { kind: 'error', text: NOT_EDITABLE_MESSAGE },
          needsReload: true,
        }}
        onReload={noop}
      />,
    )
    expect(html).toContain(NOT_EDITABLE_MESSAGE)
    expect(html).toContain('>Reload<')
  })

  it('shows the read-only notice for an approved Template with no message', () => {
    const html = renderToString(
      <WizardMessage state={{ ...base, status: 'approved' }} onReload={noop} />,
    )
    expect(html).toContain('This template is approved and cannot be edited')
  })

  it('shows the in-review notice for an in_review Template with no message', () => {
    const html = renderToString(
      <WizardMessage
        state={{ ...base, status: 'in_review' }}
        onReload={noop}
      />,
    )
    expect(html).toContain('This template is in review')
  })

  it('shows nothing for a rejected Template with no message', () => {
    const html = renderToString(
      <WizardMessage state={{ ...base, status: 'rejected' }} onReload={noop} />,
    )
    expect(html).toBe('')
  })

  it('shows nothing for a draft Template with no message', () => {
    const html = renderToString(
      <WizardMessage state={{ ...base, status: 'draft' }} onReload={noop} />,
    )
    expect(html).toBe('')
  })
})
