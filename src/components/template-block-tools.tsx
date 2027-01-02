import { useRef } from 'react'
import { BLOCK_LIMIT_TEXT } from '../lib/wizard-blocks'
import { button, focus, useModalDialog } from './modal-dialog'

/**
 * Add, move and remove controls for the open Block step (or the "Add your first Block"
 * step, where only Add is offered). `blockPosition` is the open Block's index, if any.
 */
export function BlockTools({
  blockPosition,
  blockCount,
  canAdd,
  disabled,
  onAdd,
  onMove,
  onRemove,
}: {
  blockPosition: number | null
  blockCount: number
  canAdd: boolean
  disabled: boolean
  onAdd: () => void
  onMove: (delta: -1 | 1) => void
  onRemove: () => void
}) {
  const hasBlock = blockPosition !== null
  return (
    <div
      role="group"
      aria-label="Blocks"
      className="flex flex-wrap items-center gap-3"
    >
      <button
        type="button"
        className={`${button} bg-card-mint`}
        disabled={disabled || !canAdd}
        aria-describedby={canAdd ? undefined : 'block-limit-note'}
        onClick={onAdd}
      >
        Add Block
      </button>
      {canAdd ? null : (
        <span id="block-limit-note" className="text-sm">
          {BLOCK_LIMIT_TEXT}
        </span>
      )}
      {hasBlock ? (
        <>
          <button
            type="button"
            className={`${button} bg-white`}
            disabled={disabled || blockPosition === 0}
            onClick={() => onMove(-1)}
          >
            Move up
          </button>
          <button
            type="button"
            className={`${button} bg-white`}
            disabled={disabled || blockPosition === blockCount - 1}
            onClick={() => onMove(1)}
          >
            Move down
          </button>
          <button
            type="button"
            className={`${button} bg-white`}
            disabled={disabled}
            onClick={onRemove}
          >
            Remove Block
          </button>
        </>
      ) : null}
    </div>
  )
}

/** Modal confirm for removing a Block. Escape and Cancel both keep the Block. */
export function RemoveBlockDialog({
  name,
  onCancel,
  onConfirm,
}: {
  name: string
  onCancel: () => void
  onConfirm: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useModalDialog(ref)
  return (
    <dialog
      ref={ref}
      aria-labelledby="remove-block-title"
      aria-describedby="remove-block-desc"
      role="alertdialog"
      className="text-ink m-auto rounded-2xl border border-current bg-white p-6"
      onCancel={(e) => {
        e.preventDefault()
        onCancel()
      }}
    >
      <h2 id="remove-block-title" className="font-semibold">
        Remove this Block?
      </h2>
      <p id="remove-block-desc">
        {`"${name.trim() || 'Untitled'}" will be removed from the Template and the change is saved right away.`}
      </p>
      <div className="mt-4 flex gap-3">
        <button
          type="button"
          autoFocus
          className={`${button} bg-white`}
          onClick={onCancel}
        >
          Cancel
        </button>
        <button
          type="button"
          className={`${button} bg-pink-button ${focus}`}
          onClick={onConfirm}
        >
          Remove
        </button>
      </div>
    </dialog>
  )
}
