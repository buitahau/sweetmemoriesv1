import { and, eq, inArray, sql } from 'drizzle-orm'
import { requireAdmin } from '../auth/admin'
import { getDb } from '../db'
import { template, type TemplateStatus } from '../db/schema/template'
import { checkDefinition, type CheckResult } from './check-definition'
import { validateTemplateDefinition, type ValidationErrors } from './definition'
import { allowedFrom, nextStatus } from './transitions'

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export type SubmitResult =
  | { ok: true; revision: number; status: 'in_review' }
  | { ok: false; error: 'validation'; errors: ValidationErrors }
  | { ok: false; error: 'no_blocks' }
  | { ok: false; error: 'checks_failed'; checkResult: CheckResult }
  | { ok: false; error: 'not_found' }
  | { ok: false; error: 'not_editable'; status: TemplateStatus }
  | { ok: false; error: 'conflict' }

/**
 * Submits a Template for review. Admin only. Re-validates and re-checks the stored
 * definition (the client is never trusted), requires at least 1 Block and zero check
 * errors, then moves `draft | rejected -> in_review` in one conditional UPDATE that
 * matches the expected revision, bumps `revision` and sets `submitted_at`.
 */
export async function submitTemplateForReview(
  request: Request,
  input: unknown,
  setHeader?: (name: string, value: string) => void,
): Promise<SubmitResult> {
  setHeader?.('Cache-Control', 'no-store')
  setHeader?.('X-Robots-Tag', 'noindex')
  await requireAdmin(request)

  const raw = (
    typeof input === 'object' && input !== null ? input : {}
  ) as Record<string, unknown>
  const id = raw.templateId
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

  const db = getDb()
  const [current] = await db
    .select({
      name: template.name,
      description: template.description,
      definition: template.definition,
      status: template.status,
      revision: template.revision,
    })
    .from(template)
    .where(eq(template.id, id))
    .limit(1)
  if (!current) return { ok: false, error: 'not_found' }
  if (nextStatus(current.status, 'submit') === null) {
    return { ok: false, error: 'not_editable', status: current.status }
  }
  if (current.revision !== expected) return { ok: false, error: 'conflict' }

  const validated = validateTemplateDefinition({
    name: current.name,
    description: current.description,
    definition: current.definition,
  })
  if (!validated.ok) {
    return { ok: false, error: 'validation', errors: validated.errors }
  }
  if (validated.value.definition.blocks.length < 1) {
    return { ok: false, error: 'no_blocks' }
  }
  const { checkResult } = checkDefinition(validated.value.definition)
  if (Object.keys(checkResult).length > 0) {
    return { ok: false, error: 'checks_failed', checkResult }
  }

  const updated = await db
    .update(template)
    .set({
      status: nextStatus(current.status, 'submit') ?? 'in_review',
      submittedAt: sql`now()`,
      updatedAt: sql`now()`,
      checkResult,
      revision: sql`${template.revision} + 1`,
    })
    .where(
      and(
        eq(template.id, id),
        eq(template.revision, expected),
        inArray(template.status, [...allowedFrom('submit')]),
      ),
    )
    .returning({ revision: template.revision })
  if (updated.length > 0) {
    return { ok: true, revision: updated[0].revision, status: 'in_review' }
  }

  // Lost a race between the read and the update: classify again.
  const [now] = await db
    .select({ status: template.status })
    .from(template)
    .where(eq(template.id, id))
    .limit(1)
  if (!now) return { ok: false, error: 'not_found' }
  if (nextStatus(now.status, 'submit') === null) {
    return { ok: false, error: 'not_editable', status: now.status }
  }
  return { ok: false, error: 'conflict' }
}
