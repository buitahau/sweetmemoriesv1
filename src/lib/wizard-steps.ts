// Pure step logic for the Template wizard: step order, labels, paths and the state of
// the Back/Next/Save bar. No I/O, no React.
import type { BlockType, TemplateBlock } from '../server/templates/definition'

/** Display label for each Block type. */
export const BLOCK_TYPE_LABELS: Record<BlockType, string> = {
  text: 'Text',
  timeline: 'Timeline',
  gallery: 'Gallery',
  carousel: 'Carousel',
  photoGrid: '3×3 Photo Grid',
  custom: 'Custom',
}

export type WizardStep =
  | { kind: 'details'; label: string }
  | { kind: 'wrapper'; label: string }
  | { kind: 'block'; label: string; blockId: string }
  | { kind: 'empty'; label: string }

/** Details, Wrapper, then one step per Block; with no Blocks, an "Add your first Block" step. */
export function buildSteps(
  blocks: Pick<TemplateBlock, 'id' | 'name'>[],
): WizardStep[] {
  const steps: WizardStep[] = [
    { kind: 'details', label: 'Details' },
    { kind: 'wrapper', label: 'Wrapper' },
  ]
  if (blocks.length === 0) {
    steps.push({ kind: 'empty', label: 'Add your first Block' })
    return steps
  }
  blocks.forEach((b, i) =>
    steps.push({
      kind: 'block',
      blockId: b.id,
      label: `Block ${i + 1} · ${b.name.trim() || 'Untitled'}`,
    }),
  )
  return steps
}

/** Path of a step; `templateId` is `null` for a Template that is not created yet. */
export function stepPath(templateId: string | null, step: WizardStep): string {
  const base = `/admin/templates/${templateId ?? 'new'}`
  switch (step.kind) {
    case 'details':
      return `${base}/details`
    case 'wrapper':
      return `${base}/wrapper`
    case 'empty':
      return `${base}/blocks`
    case 'block':
      return `${base}/blocks/${step.blockId}`
  }
}

/** Path of the Block step for `blockId`, or of the "Add your first Block" step when `null`. */
export function blockStepPath(
  templateId: string | null,
  blockId: string | null,
): string {
  return stepPath(
    templateId,
    blockId === null
      ? { kind: 'empty', label: '' }
      : { kind: 'block', label: '', blockId },
  )
}

/** Index of the current step from the URL parts, or -1 when it matches none. */
export function findStepIndex(
  steps: WizardStep[],
  current: { kind: WizardStep['kind']; blockId?: string },
): number {
  return steps.findIndex(
    (s) =>
      s.kind === current.kind &&
      (s.kind !== 'block' || s.blockId === current.blockId),
  )
}

export const LAST_STEP_TEXT = 'This is the last step'

export type BarState = {
  backDisabled: boolean
  nextDisabled: boolean
  /** Shown as the Next button's description when it is disabled because it is the last step. */
  nextDescription: string | null
  saveDisabled: boolean
  showSubmit: boolean
}

export function barState(
  steps: WizardStep[],
  index: number,
  opts: { readOnly: boolean },
): BarState {
  const last = index === steps.length - 1
  const step = steps[index] as WizardStep | undefined
  return {
    backDisabled: index <= 0,
    nextDisabled: last || index < 0,
    nextDescription: last ? LAST_STEP_TEXT : null,
    saveDisabled: opts.readOnly,
    showSubmit: !opts.readOnly && last && step?.kind === 'block',
  }
}

/** Reads the current step from a wizard pathname (`/admin/templates/<id|new>/...`). */
export function parseStep(
  pathname: string,
): { kind: WizardStep['kind']; blockId?: string } | null {
  const parts = pathname.split('/').filter(Boolean)
  // ['admin', 'templates', id, section, blockId?]
  const [, , , section, blockId] = parts
  if (section === 'details') return { kind: 'details' }
  if (section === 'wrapper') return { kind: 'wrapper' }
  if (section === 'blocks') {
    return blockId ? { kind: 'block', blockId } : { kind: 'empty' }
  }
  return null
}
