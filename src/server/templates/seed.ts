// Local-only Template seed helper for e2e and local development (template-list
// task 04, ADR 0009). It is imported by tests and scripts only, never by a route
// or server function. It refuses any database that is not local, the same rule
// as `check_seed_allowed` in e2e/helpers.py. Keep both in step: `seed_template`
// there writes the same definition and `check_result`.
import { template, TEMPLATE_STATUSES } from '../db/schema/template'
import type { TemplateStatus } from '../db/schema/template'
import type { BlockType, ValidDefinition } from './definition'
import { MAX_BLOCKS } from './definition'

export type SeedTemplateInput = {
  name: string
  status: TemplateStatus
  blockCount: number
  /** Block types by position; missing entries (or none) default to `text`. */
  blockTypes?: BlockType[]
  /** Index of a Block that gets a failing script, and a matching `check_result`. */
  scriptErrorOnBlock?: number
  /** User id of the creating Admin. */
  createdBy: string
  updatedAt: Date
}

export class SeedRefusedError extends Error {}

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]', '::1'])

/** Throws SeedRefusedError unless the database URL points at a local host. The message never contains the URL. */
export function assertLocalDatabase(databaseUrl: string | undefined): void {
  if (!databaseUrl) throw new SeedRefusedError('the database URL is not set')
  let host: string
  try {
    host = new URL(databaseUrl).hostname
  } catch {
    throw new SeedRefusedError('the database URL is not valid')
  }
  if (!LOCAL_HOSTS.has(host) && !host.endsWith('.localhost')) {
    throw new SeedRefusedError(
      'the seed helper only runs against a local database',
    )
  }
}

export const SEED_SCRIPT_ERROR = 'Script is not allowed: uses eval'

function blockId(index: number): string {
  return `00000000-0000-4000-8000-${String(index + 1).padStart(12, '0')}`
}

/** Builds the `definition` and `check_result` for a seeded Template. Pure. */
export function buildSeedContent(
  input: Pick<
    SeedTemplateInput,
    'blockCount' | 'blockTypes' | 'scriptErrorOnBlock'
  >,
): { definition: ValidDefinition; checkResult: Record<string, string[]> } {
  const { blockCount, blockTypes, scriptErrorOnBlock } = input
  if (
    !Number.isInteger(blockCount) ||
    blockCount < 0 ||
    blockCount > MAX_BLOCKS
  ) {
    throw new RangeError(`blockCount must be 0 to ${MAX_BLOCKS}`)
  }
  if (
    scriptErrorOnBlock !== undefined &&
    (!Number.isInteger(scriptErrorOnBlock) ||
      scriptErrorOnBlock < 0 ||
      scriptErrorOnBlock >= blockCount)
  ) {
    throw new RangeError('scriptErrorOnBlock must be a Block index')
  }
  const blocks = Array.from({ length: blockCount }, (_, i) => {
    const type = blockTypes?.[i] ?? 'text'
    return {
      id: blockId(i),
      position: i,
      type,
      name: `Block ${i + 1}`,
      classes: '',
      css: '',
      compiledCss: '',
      script: i === scriptErrorOnBlock ? 'eval("1")' : '',
      ...(type === 'custom' ? { markup: '<p></p>', fields: [] } : {}),
    }
  })
  return {
    definition: {
      version: 1,
      wrapper: { classes: '', css: '', compiledCss: '', script: '' },
      blocks,
    },
    checkResult:
      scriptErrorOnBlock === undefined
        ? {}
        : { [`blocks.${scriptErrorOnBlock}.script`]: [SEED_SCRIPT_ERROR] },
  }
}

type InsertableDb = {
  insert: (t: typeof template) => {
    values: (v: typeof template.$inferInsert) => {
      returning: (s: { id: typeof template.id }) => Promise<{ id: string }[]>
    }
  }
}

/** Inserts one Template in any status and returns its id. Refuses a non-local database first; the caller passes the URL it connected with. */
export async function seedTemplate(
  db: unknown,
  input: SeedTemplateInput,
  databaseUrl: string | undefined,
): Promise<string> {
  assertLocalDatabase(databaseUrl)
  if (!TEMPLATE_STATUSES.includes(input.status)) {
    throw new RangeError(`unknown status ${String(input.status)}`)
  }
  const { definition, checkResult } = buildSeedContent(input)
  const [row] = await (db as InsertableDb)
    .insert(template)
    .values({
      name: input.name,
      status: input.status,
      definition,
      checkResult,
      createdBy: input.createdBy,
      createdAt: input.updatedAt,
      updatedAt: input.updatedAt,
      submittedAt: input.status === 'draft' ? null : input.updatedAt,
    })
    .returning({ id: template.id })
  return row.id
}
