import { useBlocker, useNavigate } from '@tanstack/react-router'
import { createContext, useContext, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import {
  initialState,
  isDirty,
  isReadOnly,
  saveAndMove,
  saveDraft,
} from '../lib/wizard-save'
import type { SaveFn, WizardDraft, WizardState } from '../lib/wizard-save'
import {
  barState,
  buildSteps,
  findStepIndex,
  stepPath,
} from '../lib/wizard-steps'
import type { WizardStep } from '../lib/wizard-steps'
import type { WizardTemplate } from '../server/templates/save'

const focus =
  'focus-visible:outline-3 focus-visible:outline-offset-4 focus-visible:outline-link'
const button = `text-ink inline-flex min-h-[44px] items-center rounded-full px-6 font-bold disabled:opacity-50 ${focus}`

type WizardContextValue = {
  state: WizardState
  readOnly: boolean
  /** Step pages edit the draft through this; the shell saves it. */
  updateDraft: (patch: Partial<WizardDraft>) => void
}

const WizardContext = createContext<WizardContextValue | null>(null)

export function useWizard(): WizardContextValue {
  const ctx = useContext(WizardContext)
  if (!ctx) throw new Error('useWizard must be used inside TemplateWizard')
  return ctx
}

export function StepIndicator({
  steps,
  index,
  templateId,
}: {
  steps: WizardStep[]
  index: number
  templateId: string | null
}) {
  return (
    <nav aria-label="Template steps">
      <ol className="flex flex-wrap gap-2">
        {steps.map((s, i) => (
          <li key={stepPath(templateId, s)}>
            <a
              href={stepPath(templateId, s)}
              aria-current={i === index ? 'step' : undefined}
              className={`inline-block rounded-full px-4 py-1 ${focus} ${i === index ? 'bg-pink-button font-bold' : 'bg-white underline'}`}
            >
              {s.label}
            </a>
          </li>
        ))}
      </ol>
    </nav>
  )
}

export function ActionBar({
  steps,
  index,
  readOnly,
  busy,
  onBack,
  onNext,
  onSave,
  onSubmit,
}: {
  steps: WizardStep[]
  index: number
  readOnly: boolean
  busy?: boolean
  onBack: () => void
  onNext: () => void
  onSave: () => void
  onSubmit?: () => void
}) {
  const bar = barState(steps, index, { readOnly })
  return (
    <div className="flex flex-wrap items-center gap-3">
      <button
        type="button"
        className={`${button} bg-white`}
        disabled={bar.backDisabled || busy}
        onClick={onBack}
      >
        Back
      </button>
      <button
        type="button"
        className={`${button} bg-white`}
        disabled={bar.nextDisabled || busy}
        aria-describedby={bar.nextDescription ? 'last-step-note' : undefined}
        onClick={onNext}
      >
        Next
      </button>
      {bar.nextDescription ? (
        <span id="last-step-note" className="text-sm">
          {bar.nextDescription}
        </span>
      ) : null}
      <button
        type="button"
        className={`${button} bg-pink-button`}
        disabled={bar.saveDisabled || busy}
        onClick={onSave}
      >
        Save
      </button>
      {bar.showSubmit ? (
        // Wired by the submit-for-review task; disabled until then.
        <button
          type="button"
          className={`${button} bg-card-mint`}
          disabled={!onSubmit || busy}
          onClick={onSubmit}
        >
          Submit for review
        </button>
      ) : null}
    </div>
  )
}

export function WizardMessage({
  state,
  onReload,
}: {
  state: WizardState
  onReload: () => void
}) {
  if (isReadOnly(state.status) && !state.message) {
    return (
      <p role="status">
        This template is read-only. You can look but not edit.
      </p>
    )
  }
  if (!state.message) return null
  return (
    <p role={state.message.kind === 'error' ? 'alert' : 'status'}>
      {state.message.text}
      {state.needsReload ? (
        <>
          {' '}
          <button
            type="button"
            className={`text-link font-bold underline ${focus}`}
            onClick={onReload}
          >
            Reload
          </button>
        </>
      ) : null}
    </p>
  )
}

const defaultSave: SaveFn = async (input) => {
  const { saveTemplateDraftFn } = await import('../server/templates/save.fn')
  return saveTemplateDraftFn({ data: input })
}

/**
 * Shell for every wizard step: step indicator, the open step (children), and the
 * Back/Next/Save bar. Holds the draft and the latest `revision` in client state.
 * Remount it (key) to reset from fresh loader data.
 */
export function TemplateWizard({
  template,
  current,
  children,
  save = defaultSave,
}: {
  template: WizardTemplate | null
  current: { kind: WizardStep['kind']; blockId?: string }
  children: ReactNode
  save?: SaveFn
}) {
  const navigate = useNavigate()
  const [state, setStateRaw] = useState(() => initialState(template))
  const [busy, setBusy] = useState(false)
  // The ref is updated synchronously so the blocker sees a save before the re-render.
  const stateRef = useRef(state)
  const setState = (s: WizardState) => {
    stateRef.current = s
    setStateRaw(s)
  }

  const allowLeave = useRef(false)
  useBlocker({
    shouldBlockFn: () =>
      !allowLeave.current &&
      !isReadOnly(stateRef.current.status) &&
      isDirty(stateRef.current),
    enableBeforeUnload: () =>
      !allowLeave.current &&
      !isReadOnly(stateRef.current.status) &&
      isDirty(stateRef.current),
  })

  const steps = buildSteps(state.draft.definition.blocks)
  const index = findStepIndex(steps, current)
  const readOnly = isReadOnly(state.status)

  const updateDraft = (patch: Partial<WizardDraft>) => {
    if (isReadOnly(stateRef.current.status)) return
    setState({
      ...stateRef.current,
      draft: { ...stateRef.current.draft, ...patch },
    })
  }

  const run = async (fn: () => Promise<void>) => {
    setBusy(true)
    try {
      await fn()
    } finally {
      setBusy(false)
    }
  }

  const onSave = () =>
    run(async () => {
      const before = stateRef.current
      const next = await saveDraft(before, save)
      setState(next)
      if (before.id === null && next.id !== null) {
        await navigate({ to: stepPath(next.id, steps[0]) })
      }
    })

  const move = (delta: -1 | 1) =>
    run(async () => {
      const target = steps[index + delta]
      const r = await saveAndMove(stateRef.current, save, (id) =>
        stepPath(id, target),
      )
      setState(r.state)
      if (r.navigateTo) await navigate({ to: r.navigateTo })
    })

  const onReload = () => {
    allowLeave.current = true
    window.location.reload()
  }

  return (
    <WizardContext.Provider value={{ state, readOnly, updateDraft }}>
      <main className="bg-cream text-ink font-body min-h-screen px-4 py-8 text-[17px] leading-[1.55] md:px-8">
        <div className="mx-auto flex max-w-4xl flex-col gap-6">
          <StepIndicator steps={steps} index={index} templateId={state.id} />
          <WizardMessage state={state} onReload={onReload} />
          <section className="rounded-2xl bg-white p-6">{children}</section>
          <ActionBar
            steps={steps}
            index={index}
            readOnly={readOnly}
            busy={busy}
            onBack={() => move(-1)}
            onNext={() => move(1)}
            onSave={onSave}
          />
        </div>
      </main>
    </WizardContext.Provider>
  )
}
