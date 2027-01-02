import { useBlocker, useLocation, useNavigate } from '@tanstack/react-router'
import { createContext, useContext, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import {
  initialState,
  isLocked,
  isReadOnly,
  readOnlyNotice,
  keepEdits,
  saveAndMove,
  saveDraft,
  shouldBlockLeave,
} from '../lib/wizard-save'
import type { SaveFn, WizardDraft, WizardState } from '../lib/wizard-save'
import {
  barState,
  buildSteps,
  findStepIndex,
  blockStepPath,
  stepPath,
} from '../lib/wizard-steps'
import type { WizardStep } from '../lib/wizard-steps'
import { button, focus, useModalDialog } from './modal-dialog'
import { AddBlockPicker } from './add-block-picker'
import { BlockTools, RemoveBlockDialog } from './template-block-tools'
import {
  addBlock,
  blockToOpenAfterRemove,
  canAddBlock,
  moveBlock,
  removeBlock,
} from '../lib/wizard-blocks'
import type {
  TemplateBlock,
  ValidDefinition,
} from '../server/templates/definition'
import type { WizardTemplate } from '../server/templates/save'

type WizardContextValue = {
  state: WizardState
  readOnly: boolean
  /** Step pages edit the draft through this; the shell saves it. */
  updateDraft: (patch: Partial<WizardDraft>) => void
  /** Drops the errors whose key is `prefix` or starts with `prefix.` (their rows changed). */
  clearErrors: (prefix: string) => void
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
  onGo,
}: {
  steps: WizardStep[]
  index: number
  templateId: string | null
  /** Plain left click goes through here (save, then navigate) instead of a page load. */
  onGo?: (step: WizardStep) => void
}) {
  return (
    <nav aria-label="Template steps">
      <ol className="flex flex-wrap gap-2">
        {steps.map((s, i) => (
          <li key={stepPath(templateId, s)}>
            {templateId === null ? (
              // The other steps have no page until the Template is created.
              <span
                aria-current={i === index ? 'step' : undefined}
                className={`inline-block rounded-full px-4 py-1 ${i === index ? 'bg-pink-button font-bold' : 'bg-white'}`}
              >
                {s.label}
              </span>
            ) : (
              <a
                href={stepPath(templateId, s)}
                aria-current={i === index ? 'step' : undefined}
                className={`inline-block rounded-full px-4 py-1 ${focus} ${i === index ? 'bg-pink-button font-bold' : 'bg-white underline'}`}
                onClick={(e) => {
                  if (
                    !onGo ||
                    e.defaultPrevented ||
                    e.button !== 0 ||
                    e.metaKey ||
                    e.ctrlKey ||
                    e.shiftKey ||
                    e.altKey
                  ) {
                    return
                  }
                  e.preventDefault()
                  onGo(s)
                }}
              >
                {s.label}
              </a>
            )}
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
    return <p role="status">{readOnlyNotice(state.status)}</p>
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

/** Modal confirm for unsaved changes. Escape and Stay both keep the Admin on the page. */
export function LeaveDialog({
  created,
  onStay,
  onLeave,
}: {
  /** The Template already exists (a Next save created it) but newer edits are unsaved. */
  created: boolean
  onStay: () => void
  onLeave: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useModalDialog(ref)
  return (
    <dialog
      ref={ref}
      aria-labelledby="leave-title"
      aria-describedby="leave-desc"
      role="alertdialog"
      className="text-ink m-auto rounded-2xl border border-current bg-white p-6"
      onCancel={(e) => {
        // Escape chooses Stay.
        e.preventDefault()
        onStay()
      }}
    >
      <h2 id="leave-title" className="font-semibold">
        Leave this page?
      </h2>
      <p id="leave-desc">
        {created
          ? 'This Template was already created, but your latest changes are not saved. If you leave, those changes are lost.'
          : 'You have unsaved changes to this Template. If you leave, they are lost.'}
      </p>
      <div className="mt-4 flex gap-3">
        <button
          type="button"
          autoFocus
          className={`${button} bg-pink-button`}
          onClick={onStay}
        >
          Stay
        </button>
        <button
          type="button"
          className={`${button} bg-white`}
          onClick={onLeave}
        >
          Leave without saving
        </button>
      </div>
    </dialog>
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
  // A Save that just created the Template hands its "Saved" message to the new route.
  const handedMessage = useLocation({
    select: (l) =>
      (l.state as { wizardMessage?: WizardState['message'] }).wizardMessage,
  })
  const [state, setStateRaw] = useState(() => ({
    ...initialState(template),
    message: template ? (handedMessage ?? null) : null,
  }))
  const [busy, setBusy] = useState(false)
  const [picking, setPicking] = useState(false)
  const [removing, setRemoving] = useState<TemplateBlock | null>(null)
  // The ref is updated synchronously so the blocker sees a save before the re-render.
  const stateRef = useRef(state)
  const setState = (s: WizardState) => {
    stateRef.current = s
    setStateRaw(s)
  }

  const allowLeave = useRef(false)
  const shouldBlock = () =>
    !allowLeave.current && shouldBlockLeave(stateRef.current)
  const blocker = useBlocker({
    shouldBlockFn: shouldBlock,
    enableBeforeUnload: shouldBlock,
    withResolver: true,
  })

  const blocked = blocker.status === 'blocked'
  const steps = buildSteps(state.draft.definition.blocks)
  const index = findStepIndex(steps, current)
  const readOnly = isLocked(state)

  const updateDraft = (patch: Partial<WizardDraft>) => {
    if (isLocked(stateRef.current)) return
    setState({
      ...stateRef.current,
      draft: { ...stateRef.current.draft, ...patch },
    })
  }

  const clearErrors = (prefix: string) => {
    const errors = Object.fromEntries(
      Object.entries(stateRef.current.errors).filter(
        ([k]) => k !== prefix && !k.startsWith(`${prefix}.`),
      ),
    )
    setState({ ...stateRef.current, errors })
  }

  const run = async (fn: () => Promise<void>) => {
    setBusy(true)
    try {
      await fn()
    } finally {
      setBusy(false)
    }
  }

  // Runs a save and applies its result without dropping edits made meanwhile.
  // `edited` tells the caller not to navigate away from those edits.
  const finishSave = (before: WizardState, result: WizardState) => {
    setState(keepEdits(stateRef.current, result))
    return stateRef.current.draft !== before.draft
  }

  const goTo = async (path: string, message: WizardState['message']) => {
    // Only the Template-creating navigation hands the message over (new wizard instance).
    await navigate(
      template === null
        ? { to: path, state: { wizardMessage: message } as never }
        : { to: path },
    )
  }

  const onSave = () =>
    run(async () => {
      const before = stateRef.current
      const next = await saveDraft(before, save)
      const edited = finishSave(before, next)
      // On `/new` the URL becomes the Template's page once it exists.
      if (template === null && next.id !== null && !edited) {
        await goTo(stepPath(next.id, steps[0]), next.message)
      }
    })

  const moveTo = (target: WizardStep) =>
    run(async () => {
      const before = stateRef.current
      const r = await saveAndMove(before, save, (id) => stepPath(id, target))
      if (r.state !== before) finishSave(before, r.state)
      // Newer edits made during the save are not dropped: the blocker warns about them.
      if (r.navigateTo) {
        await goTo(r.navigateTo, r.state === before ? null : r.state.message)
      }
    })

  const move = (delta: -1 | 1) => moveTo(steps[index + delta])

  // Add, remove and move save at once (with any other edits in the draft). `change` is
  // applied to the draft as it is after the save, so edits typed meanwhile survive. When
  // the save fails the structure change is dropped so the screen matches what is stored.
  const saveStructure = (
    change: (def: ValidDefinition) => ValidDefinition | null,
    pathAfter: string | null,
  ) =>
    run(async () => {
      const before = stateRef.current
      if (isLocked(before) || before.id === null) return
      const definition = change(before.draft.definition)
      if (!definition) return
      const sent = { ...before.draft, definition }
      const next = await saveDraft({ ...before, draft: sent }, save)
      if (next.message?.kind !== 'success') {
        // Errors are indexed by the reordered/shortened definition, so show the message only.
        setState({ ...next, draft: stateRef.current.draft, errors: {} })
        return
      }
      const current = stateRef.current.draft
      setState({
        ...next,
        draft: {
          ...current,
          definition: change(current.definition) ?? current.definition,
        },
      })
      if (pathAfter !== null) await goTo(pathAfter, null)
    })

  const blocks = state.draft.definition.blocks
  const openBlock = blocks.find((b) => b.id === current.blockId)

  const onPick = (block: TemplateBlock) => {
    setPicking(false)
    void saveStructure(
      (def) => addBlock(def, block),
      blockStepPath(state.id, block.id),
    )
  }

  const onConfirmRemove = () => {
    const target = removing
    setRemoving(null)
    if (!target) return
    const def = stateRef.current.draft.definition
    void saveStructure(
      (d) => removeBlock(d, target.id),
      blockStepPath(state.id, blockToOpenAfterRemove(def, target.id)),
    )
  }

  const onMoveBlock = (delta: -1 | 1) => {
    if (!openBlock) return
    // The URL keeps the Block id, so no navigation is needed.
    void saveStructure((def) => moveBlock(def, openBlock.id, delta), null)
  }

  const onReload = () => {
    allowLeave.current = true
    window.location.reload()
  }

  return (
    <WizardContext.Provider
      value={{ state, readOnly, updateDraft, clearErrors }}
    >
      <main className="bg-cream text-ink font-body min-h-screen px-4 py-8 text-[17px] leading-[1.55] md:px-8">
        <div className="mx-auto flex max-w-4xl flex-col gap-6">
          <StepIndicator
            steps={steps}
            index={index}
            templateId={state.id}
            onGo={(step) => {
              if (!busy && !blocked) void moveTo(step)
            }}
          />
          <WizardMessage state={state} onReload={onReload} />
          <section className="rounded-2xl bg-white p-6">{children}</section>
          {!readOnly &&
          state.id !== null &&
          (current.kind === 'block' || current.kind === 'empty') ? (
            <BlockTools
              blockPosition={openBlock ? blocks.indexOf(openBlock) : null}
              blockCount={blocks.length}
              canAdd={canAddBlock(blocks.length)}
              disabled={busy || blocked}
              onAdd={() => setPicking(true)}
              onMove={onMoveBlock}
              onRemove={() => openBlock && setRemoving(openBlock)}
            />
          ) : null}
          {picking ? (
            <AddBlockPicker
              position={blocks.length}
              onPick={onPick}
              onClose={() => setPicking(false)}
            />
          ) : null}
          {removing ? (
            <RemoveBlockDialog
              name={removing.name}
              onCancel={() => setRemoving(null)}
              onConfirm={onConfirmRemove}
            />
          ) : null}
          {blocked ? (
            <LeaveDialog
              created={template === null && state.id !== null}
              onStay={() => blocker.reset?.()}
              onLeave={() => blocker.proceed?.()}
            />
          ) : null}
          <ActionBar
            steps={steps}
            index={index}
            readOnly={readOnly}
            busy={busy || blocked}
            onBack={() => move(-1)}
            onNext={() => move(1)}
            onSave={onSave}
          />
        </div>
      </main>
    </WizardContext.Provider>
  )
}
