import type { TemplateStatus } from '../db/schema/template'

/**
 * The single owner of Template status transitions (ADR 0011). The only action today
 * is `submit`: `draft | rejected -> in_review`. No action yields `approved`; approval
 * belongs to the review queue, which does not exist yet.
 */
export type TemplateAction = 'submit'

const TRANSITIONS: Record<
  TemplateAction,
  { from: readonly TemplateStatus[]; to: TemplateStatus }
> = {
  submit: { from: ['draft', 'rejected'], to: 'in_review' },
}

/** Statuses an action may start from (used in the conditional UPDATE's WHERE). */
export function allowedFrom(action: TemplateAction): readonly TemplateStatus[] {
  return TRANSITIONS[action].from
}

/** The status after `action`, or null when it is not allowed from `from`. */
export function nextStatus(
  from: TemplateStatus,
  action: TemplateAction,
): TemplateStatus | null {
  const t = TRANSITIONS[action]
  return t.from.includes(from) ? t.to : null
}
