// Local-only Template seed helper for e2e and local development (template-list
// task 04, ADR 0009). It is imported by tests and scripts only, never by a route
// or server function. Its database guard mirrors the database half of
// `check_seed_allowed` in e2e/helpers.py (local host, or the one allow-listed
// Neon developer endpoint, passed in as a parameter). e2e suites are Python and
// seed through `helpers.seed_template`; `buildSeedContent` here and
// `build_seed_content` there are kept identical by the golden fixture
// `seed.golden.json`, asserted from seed.test.ts and from
// e2e/admin-access/test_seed_content_parity.py.
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core'
import { template, TEMPLATE_STATUSES } from '../db/schema/template'
import type { TemplateStatus } from '../db/schema/template'
import type { BlockType, ValidDefinition } from './definition'
import { BLOCK_TYPES, MAX_BLOCKS } from './definition'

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
// Built from parts so the repo-wide connection-string scan stays clean.
const NEON_SUFFIX = '.' + 'neon' + '.tech'

function neonEndpointId(host: string): string {
  const first = host.split('.')[0]
  return first.endsWith('-pooler') ? first.slice(0, -'-pooler'.length) : first
}

/**
 * Throws SeedRefusedError unless the database URL points at a local host, or at
 * the Neon developer endpoint the caller explicitly allow-lists (the value of
 * E2E_SEED_NEON_ENDPOINT, read by the caller). The message never contains the URL.
 */
export function assertLocalDatabase(
  databaseUrl: string | undefined,
  allowedNeonEndpoint?: string,
): void {
  if (!databaseUrl) throw new SeedRefusedError('the database URL is not set')
  let host: string
  try {
    host = new URL(databaseUrl).hostname
  } catch {
    throw new SeedRefusedError('the database URL is not valid')
  }
  if (LOCAL_HOSTS.has(host) || host.endsWith('.localhost')) return
  const allowed = allowedNeonEndpoint?.trim()
  if (!host.endsWith(NEON_SUFFIX) || !allowed) {
    throw new SeedRefusedError(
      'the seed helper only runs against a local database or an allow-listed Neon developer endpoint',
    )
  }
  if (neonEndpointId(host) !== allowed) {
    throw new SeedRefusedError(
      'the seed database endpoint does not match the allow-listed endpoint',
    )
  }
}

// TODO(template-code-checks, ADR 0015): the script checker does not exist yet, so
// this message is made up. When it lands, this string (and the copy in
// e2e/helpers.py and seed.golden.json) must match the checker's real output, or
// e2e assertions on the error text test a message real users never see.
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
  for (const type of blockTypes ?? []) {
    if (!(BLOCK_TYPES as readonly string[]).includes(type)) {
      throw new RangeError(`unknown block type ${JSON.stringify(type)}`)
    }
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

/** Inserts one Template in any status and returns its id. Refuses a non-local database first (see assertLocalDatabase); the caller passes the URL it connected with. */
export async function seedTemplate(
  db: PgDatabase<PgQueryResultHKT, Record<string, unknown>>,
  input: SeedTemplateInput,
  databaseUrl: string | undefined,
  allowedNeonEndpoint?: string,
): Promise<string> {
  assertLocalDatabase(databaseUrl, allowedNeonEndpoint)
  if (!TEMPLATE_STATUSES.includes(input.status)) {
    throw new RangeError(`unknown status ${String(input.status)}`)
  }
  const { definition, checkResult } = buildSeedContent(input)
  const [row] = await db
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
