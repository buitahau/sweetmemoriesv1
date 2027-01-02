import { useEffect, useRef } from 'react'
import { BLOCK_OPTIONS, createBlockFromOption } from '../lib/block-picker'
import type { BlockOptionId } from '../lib/block-picker'
import type { TemplateBlock } from '../server/templates/definition'

const focus =
  'focus-visible:outline-3 focus-visible:outline-offset-4 focus-visible:outline-link'

/**
 * Modal list of the 7 Block options. Picking one calls `onPick` with a new Block (fresh
 * UUID); Escape and Cancel call `onClose`. Uses the native dialog, which traps focus
 * and restores it on close.
 */
export function AddBlockPicker({
  position,
  onPick,
  onClose,
}: {
  /** Position of the new Block (its index in the Template). */
  position: number
  onPick: (block: TemplateBlock) => void
  onClose: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current
    if (!d || d.open) return
    // jsdom has no showModal; fall back to the open attribute there.
    if (typeof d.showModal === 'function') d.showModal()
    else d.setAttribute('open', '')
  }, [])
  const pick = (id: BlockOptionId) =>
    onPick(createBlockFromOption(id, position))
  return (
    <dialog
      ref={ref}
      aria-labelledby="add-block-title"
      aria-describedby="add-block-desc"
      className="text-ink m-auto w-full max-w-lg rounded-2xl border border-current bg-white p-6"
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
    >
      <h2 id="add-block-title" className="font-display text-xl font-bold">
        Add Block
      </h2>
      <p id="add-block-desc" className="mb-4">
        Choose a starting point. You can edit everything afterwards.
      </p>
      <ul className="flex flex-col gap-2">
        {BLOCK_OPTIONS.map((o, i) => (
          <li key={o.id}>
            <button
              type="button"
              autoFocus={i === 0}
              className={`w-full rounded-xl border border-current px-4 py-2 text-left ${focus}`}
              aria-describedby={`add-block-${o.id}-desc`}
              onClick={() => pick(o.id)}
            >
              <span className="block font-bold">{o.label}</span>
              <span id={`add-block-${o.id}-desc`} className="block text-sm">
                {o.description}
              </span>
            </button>
          </li>
        ))}
      </ul>
      <div className="mt-4">
        <button
          type="button"
          className={`text-ink min-h-[44px] rounded-full bg-white px-6 font-bold underline ${focus}`}
          onClick={onClose}
        >
          Cancel
        </button>
      </div>
    </dialog>
  )
}
