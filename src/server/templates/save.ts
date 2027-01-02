import { and, eq, inArray, sql } from 'drizzle-orm'
import { requireAdmin } from '../auth/admin'
import { getDb } from '../db'
import {
  template,
  type TemplateDefinition,
  type TemplateStatus,
} from '../db/schema/template'
import { checkDefinition, type CheckResult } from './check-definition'
import {
  validateTemplateDefinition,
  type ValidationErrors,
  type ValidDefinition,
} from './definition'

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** Payload for saving a Template draft. Omit `id` to create; pass `id` and `expectedRevision` to update. */
export type SaveDraftInput = {
  id?: string
  expectedRevision?: number
  name: string
  description: string
  definition: unknown
}

export type SaveDraftResult =
  | { ok: true; id: string; revision: number; checkResult?: CheckResult }
  | { ok: false; error: 'validation'; errors: ValidationErrors }
  | { ok: false; error: 'not_found' }
  | { ok: false; error: 'not_editable'; status: TemplateStatus }
  | { ok: false; error: 'conflict' }

function noStore(setHeader?: (name: string, value: string) => void) {
  setHeader?.('Cache-Control', 'no-store')
  setHeader?.('X-Robots-Tag', 'noindex')
}

/**
 * Creates or updates a draft Template. Admin only (requireAdmin throws a 401/403
 * Response before anything is read or written). The payload is validated first and
 * nothing is written on a validation error. `compiledCss` from the client is ignored
 * (the validator blanks it; `checkDefinition` recomputes it, ADR 0011).
 *
 * Update is one conditional statement that only matches the expected revision and an
 * editable status. On zero rows a follow-up read tells `not_found`, `not_editable`
 * and `conflict` apart.
 */
export async function saveTemplateDraft(
  request: Request,
  input: unknown,
  setHeader?: (name: string, value: string) => void,
): Promise<SaveDraftResult> {
  noStore(setHeader)
  const { userId } = await requireAdmin(request)

  const raw = (
    typeof input === 'object' && input !== null ? input : {}
  ) as Record<string, unknown>
  const validated = validateTemplateDefinition(raw)
  if (!validated.ok) {
    return { ok: false, error: 'validation', errors: validated.errors }
  }
  const { name, description } = validated.value
  // Code checks never reject a save (Q-tb-save-with-errors): the draft is stored and
  // the errors go to `check_result`. Submit re-checks on the server and is the gate.
  const { definition, checkResult } = checkDefinition(
    validated.value.definition,
  )
  const db = getDb()

  if (raw.id === undefined || raw.id === null) {
    const [row] = await db
      .insert(template)
      .values({
        name,
        description,
        definition: definition as TemplateDefinition,
        checkResult,
        createdBy: userId,
      })
      .returning({ id: template.id, revision: template.revision })
    return { ok: true, id: row.id, revision: row.revision, checkResult }
  }

  const id = raw.id
  if (typeof id !== 'string' || !UUID_PATTERN.test(id)) {
    return { ok: false, error: 'not_found' }
  }
  const expected = raw.expectedRevision
  if (
    typeof expected !== 'number' ||
    !Number.isInteger(expected) ||
    expected < 0
  ) {
    return {
      ok: false,
      error: 'validation',
      errors: { expectedRevision: 'Revision is required' },
    }
  }

  const updated = await db
    .update(template)
    .set({
      name,
      description,
      definition: definition as TemplateDefinition,
      checkResult,
      revision: sql`${template.revision} + 1`,
      updatedAt: sql`now()`,
    })
    .where(
      and(
        eq(template.id, id),
        eq(template.revision, expected),
        inArray(template.status, ['draft', 'rejected']),
      ),
    )
    .returning({ revision: template.revision })
  if (updated.length > 0) {
    return { ok: true, id, revision: updated[0].revision, checkResult }
  }

  const [current] = await db
    .select({ status: template.status })
    .from(template)
    .where(eq(template.id, id))
    .limit(1)
  if (!current) return { ok: false, error: 'not_found' }
  if (current.status !== 'draft' && current.status !== 'rejected') {
    return { ok: false, error: 'not_editable', status: current.status }
  }
  return { ok: false, error: 'conflict' }
}

/** Template as the wizard loads it. Never includes `created_by`. */
export type WizardTemplate = {
  id: string
  name: string
  description: string
  status: TemplateStatus
  definition: ValidDefinition
  checkResult: Record<string, string[]> | null
  revision: number
}

/** Admin-only loader for the wizard; returns `revision` for the next save, or null for an unknown or malformed id (404). */
export async function loadTemplateForWizard(
  request: Request,
  id: string,
  setHeader?: (name: string, value: string) => void,
): Promise<WizardTemplate | null> {
  noStore(setHeader)
  await requireAdmin(request)
  if (!UUID_PATTERN.test(id)) return null
  const [row] = await getDb()
    .select({
      id: template.id,
      name: template.name,
      description: template.description,
      status: template.status,
      definition: template.definition,
      checkResult: template.checkResult,
      revision: template.revision,
    })
    .from(template)
    .where(eq(template.id, id))
    .limit(1)
  return row ? { ...row, definition: row.definition as ValidDefinition } : null
}
