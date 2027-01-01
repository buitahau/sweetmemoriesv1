import { sql } from 'drizzle-orm'
import {
  check,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core'
import { user } from './auth'

// Template table (ADR 0011): one row per Template, with the wrapper and ordered
// Blocks stored in a single `definition` jsonb document, validated in code.

export const TEMPLATE_STATUSES = [
  'draft',
  'in_review',
  'approved',
  'rejected',
] as const
export type TemplateStatus = (typeof TEMPLATE_STATUSES)[number]

export type TemplateDefinition = {
  version: 1
  wrapper: { classes: string; css: string; compiledCss: string; script: string }
  blocks: unknown[]
}

export const DEFAULT_TEMPLATE_DEFINITION: TemplateDefinition = {
  version: 1,
  wrapper: { classes: '', css: '', compiledCss: '', script: '' },
  blocks: [],
}

export const template = pgTable(
  'template',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    name: text('name').notNull(),
    description: text('description').default('').notNull(),
    status: text('status', { enum: TEMPLATE_STATUSES })
      .default('draft')
      .notNull(),
    definition: jsonb('definition')
      .$type<TemplateDefinition>()
      .default(DEFAULT_TEMPLATE_DEFINITION)
      .notNull(),
    // Check errors by field path; null until a check has run.
    checkResult: jsonb('check_result').$type<Record<string, string[]>>(),
    // Optimistic concurrency counter (ADR 0011): +1 on every successful write.
    revision: integer('revision').default(0).notNull(),
    // User id of the creating Admin. Never returned to the UI or rendered.
    createdBy: text('created_by')
      .notNull()
      .references(() => user.id),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
    submittedAt: timestamp('submitted_at'),
  },
  (t) => [
    index('template_updated_at_idx').on(t.updatedAt),
    check(
      'template_status_check',
      sql`${t.status} in ('draft', 'in_review', 'approved', 'rejected')`,
    ),
    check('template_name_check', sql`char_length(${t.name}) between 1 and 80`),
    check(
      'template_description_check',
      sql`char_length(${t.description}) <= 500`,
    ),
  ],
)
