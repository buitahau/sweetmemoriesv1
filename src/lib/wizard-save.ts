// Pure save/navigate logic for the Template wizard (Q-tb-next-saves = yes: Back and
// Next save first; on `/new` Next always creates). The server function and the
// router are injected so this stays testable without a browser.
import type { SaveDraftResult } from '../server/templates/save'
import type { ValidDefinition } from '../server/templates/definition'
import type { TemplateStatus } from '../server/db/schema/template'

export type WizardDraft = {
  name: string
  description: string
  definition: ValidDefinition
}

export const CONFLICT_MESSAGE =
  'This template was changed elsewhere. Reload to get the latest version.'
export const NOT_EDITABLE_MESSAGE =
  'This template is in review and can no longer be edited'
export const NOT_FOUND_MESSAGE = 'This template no longer exists'
export const SAVE_FAILED_MESSAGE = 'Could not save. Try again.'
export const VALIDATION_MESSAGE = 'Fix the highlighted fields and try again.'
export const SAVED_MESSAGE = 'Saved'

export function emptyDraft(): WizardDraft {
  return {
    name: '',
    description: '',
    definition: {
      version: 1,
      wrapper: { classes: '', css: '', compiledCss: '', script: '' },
      blocks: [],
    },
  }
}

export type WizardState = {
  /** `null` until the Template is created. */
  id: string | null
  revision: number | null
  status: TemplateStatus
  draft: WizardDraft
  /** Last state known to be stored; the draft is dirty when it differs. */
  saved: WizardDraft
  errors: Record<string, string>
  message: { kind: 'success' | 'error'; text: string } | null
  /** Set for `conflict`: the message comes with a Reload action. */
  needsReload: boolean
}

export function initialState(
  t: {
    id: string
    revision: number
    status: TemplateStatus
    name: string
    description: string
    definition: ValidDefinition
  } | null,
): WizardState {
  const draft = t
    ? { name: t.name, description: t.description, definition: t.definition }
    : emptyDraft()
  return {
    id: t?.id ?? null,
    revision: t?.revision ?? null,
    status: t?.status ?? 'draft',
    draft,
    saved: draft,
    errors: {},
    message: null,
    needsReload: false,
  }
}

export function isReadOnly(status: TemplateStatus): boolean {
  return status !== 'draft' && status !== 'rejected'
}

export function isDirty(s: WizardState): boolean {
  return JSON.stringify(s.draft) !== JSON.stringify(s.saved)
}

/** Applies a save result to the state: keeps the latest revision and maps each failure to its message. */
export function applySaveResult(
  s: WizardState,
  sent: WizardDraft,
  r: SaveDraftResult,
): WizardState {
  if (r.ok) {
    return {
      ...s,
      id: r.id,
      revision: r.revision,
      saved: sent,
      errors: {},
      message: { kind: 'success', text: SAVED_MESSAGE },
      needsReload: false,
    }
  }
  const fail = (text: string, extra?: Partial<WizardState>): WizardState => ({
    ...s,
    errors: {},
    message: { kind: 'error', text },
    needsReload: false,
    ...extra,
  })
  switch (r.error) {
    case 'validation':
      return fail(VALIDATION_MESSAGE, { errors: r.errors })
    case 'conflict':
      return fail(CONFLICT_MESSAGE, { needsReload: true })
    case 'not_editable':
      return fail(NOT_EDITABLE_MESSAGE, { status: r.status })
    case 'not_found':
      return fail(NOT_FOUND_MESSAGE)
  }
}

export type SaveFn = (input: {
  id?: string
  expectedRevision?: number
  name: string
  description: string
  definition: ValidDefinition
}) => Promise<SaveDraftResult>

/** Saves the draft. A thrown error (network, 401/403) becomes a generic message. */
export async function saveDraft(
  s: WizardState,
  save: SaveFn,
): Promise<WizardState> {
  const sent = s.draft
  const payload =
    s.id === null || s.revision === null
      ? { ...sent }
      : { id: s.id, expectedRevision: s.revision, ...sent }
  try {
    return applySaveResult(s, sent, await save(payload))
  } catch {
    return {
      ...s,
      message: { kind: 'error', text: SAVE_FAILED_MESSAGE },
      needsReload: false,
    }
  }
}

export type MoveResult = { state: WizardState; navigateTo: string | null }

/**
 * Back and Next: save first when there is something to save (always on a Template
 * that does not exist yet), then navigate only if the save succeeded. Read-only
 * Templates just navigate. `pathFor` builds the target path from the Template id.
 */
export async function saveAndMove(
  s: WizardState,
  save: SaveFn,
  pathFor: (id: string | null) => string,
): Promise<MoveResult> {
  if (isReadOnly(s.status)) return { state: s, navigateTo: pathFor(s.id) }
  if (s.id !== null && !isDirty(s)) {
    return { state: s, navigateTo: pathFor(s.id) }
  }
  const next = await saveDraft(s, save)
  const ok = next.message?.kind === 'success'
  return { state: next, navigateTo: ok ? pathFor(next.id) : null }
}
