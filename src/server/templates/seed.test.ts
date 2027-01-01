import { PGlite } from '@electric-sql/pglite'
import { drizzle } from 'drizzle-orm/pglite'
import { migrate } from 'drizzle-orm/pglite/migrator'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core'
import { TEMPLATE_STATUSES } from '../db/schema/template'
import { validateTemplateDefinition } from './definition'
import {
  assertLocalDatabase,
  buildSeedContent,
  SEED_SCRIPT_ERROR,
  SeedRefusedError,
  seedTemplate,
} from './seed'

const SCHEME = 'postgres' + '://'
const url = (hostAndPath: string) => `${SCHEME}${hostAndPath}`
const LOCAL = url('localhost:5432/db')
let client: PGlite
let db: ReturnType<typeof drizzle>

const base = {
  name: 'Garden Party',
  status: 'draft' as const,
  blockCount: 2,
  createdBy: 'bob',
  updatedAt: new Date('2026-03-01T00:00:00Z'),
}

beforeAll(async () => {
  client = new PGlite()
  db = drizzle(client)
  await migrate(db, { migrationsFolder: join(process.cwd(), 'drizzle') })
  await client.query(
    `insert into "user" (id, name, email, email_verified, role) values ('bob', 'Bob', 'bob@example.com', true, 'admin')`,
  )
})
afterAll(async () => {
  await client.close()
})
beforeEach(async () => {
  await client.query('delete from template')
})

describe('assertLocalDatabase', () => {
  it.each([LOCAL, url('127.0.0.1/db'), url('[::1]:5432/db')])(
    'accepts %s',
    (url) => {
      expect(() => assertLocalDatabase(url)).not.toThrow()
    },
  )

  it.each([
    url('ep-cool-123456.eu-central-1.aws.' + 'neon' + '.tech/db'),
    url('db.example.com/db'),
    'not a url',
    '',
    undefined,
  ])('refuses %s without leaking the URL', (url) => {
    try {
      assertLocalDatabase(url)
      expect.unreachable()
    } catch (e) {
      expect(e).toBeInstanceOf(SeedRefusedError)
      const msg = (e as Error).message
      expect(msg).not.toContain('db.example')
      if (url) expect(msg).not.toContain(String(url))
    }
  })

  describe('allow-listed Neon endpoint', () => {
    const neon = (id: string) =>
      url(`${id}.eu-central-1.aws.` + 'neon' + '.tech/db')

    it('accepts the allow-listed endpoint, pooler or not', () => {
      expect(() => assertLocalDatabase(neon('ep-a-1'), 'ep-a-1')).not.toThrow()
      expect(() =>
        assertLocalDatabase(neon('ep-a-1-pooler'), 'ep-a-1'),
      ).not.toThrow()
    })

    it('refuses a different endpoint or an empty allow-list', () => {
      expect(() => assertLocalDatabase(neon('ep-b-2'), 'ep-a-1')).toThrow(
        SeedRefusedError,
      )
      expect(() => assertLocalDatabase(neon('ep-a-1'), '')).toThrow(
        SeedRefusedError,
      )
      expect(() => assertLocalDatabase(neon('ep-a-1'))).toThrow(
        SeedRefusedError,
      )
    })

    it('does not let the allow-list open a non-Neon host', () => {
      expect(() =>
        assertLocalDatabase(url('ep-a-1.example.com/db'), 'ep-a-1'),
      ).toThrow(SeedRefusedError)
    })
  })
})

describe('seedTemplate', () => {
  it('refuses a non-local database before touching it', async () => {
    const boom = new Proxy(
      {},
      {
        get() {
          throw new Error('db touched')
        },
      },
    )
    await expect(
      seedTemplate(
        boom as unknown as PgDatabase<
          PgQueryResultHKT,
          Record<string, unknown>
        >,
        base,
        url('x.' + 'neon' + '.tech/db'),
      ),
    ).rejects.toBeInstanceOf(SeedRefusedError)
  })

  it('creates one Template per status with the requested Block count', async () => {
    for (const status of TEMPLATE_STATUSES) {
      const id = await seedTemplate(
        db,
        { ...base, name: status, status, blockCount: 3 },
        LOCAL,
      )
      const { rows } = await client.query<{
        status: string
        definition: { blocks: unknown[] }
        check_result: unknown
        created_by: string
      }>('select * from template where id = $1', [id])
      expect(rows[0].status).toBe(status)
      expect(rows[0].definition.blocks).toHaveLength(3)
      expect(rows[0].check_result).toEqual({})
      expect(rows[0].created_by).toBe('bob')
    }
    const { rows } = await client.query('select 1 from template')
    expect(rows).toHaveLength(4)
  })

  it('honours updatedAt ordering', async () => {
    await seedTemplate(
      db,
      { ...base, name: 'Old', updatedAt: new Date('2026-01-01T00:00:00Z') },
      LOCAL,
    )
    await seedTemplate(
      db,
      { ...base, name: 'New', updatedAt: new Date('2026-03-01T00:00:00Z') },
      LOCAL,
    )
    const { rows } = await client.query<{ name: string }>(
      'select name from template order by updated_at desc',
    )
    expect(rows.map((r) => r.name)).toEqual(['New', 'Old'])
  })

  it('stores the script error in check_result', async () => {
    const id = await seedTemplate(
      db,
      { ...base, status: 'rejected', scriptErrorOnBlock: 1 },
      LOCAL,
    )
    const { rows } = await client.query<{ check_result: unknown }>(
      'select check_result from template where id = $1',
      [id],
    )
    expect(rows[0].check_result).toEqual({
      'blocks.1.script': [SEED_SCRIPT_ERROR],
    })
  })

  it('rejects an unknown status', async () => {
    await expect(
      seedTemplate(db, { ...base, status: 'bogus' as never }, LOCAL),
    ).rejects.toBeInstanceOf(RangeError)
  })
})

describe('buildSeedContent', () => {
  it('rejects an unknown block type at runtime', () => {
    expect(() =>
      buildSeedContent({
        blockCount: 1,
        blockTypes: ['bogus' as never],
      }),
    ).toThrow(RangeError)
  })

  it('matches the golden fixture shared with the Python seeder', () => {
    const golden = JSON.parse(
      readFileSync(join(__dirname, 'seed.golden.json'), 'utf8'),
    )
    const out = buildSeedContent(golden.input)
    expect(out.definition).toEqual(golden.definition)
    expect(out.checkResult).toEqual(golden.checkResult)
  })

  it('produces definitions that pass the validator', () => {
    for (const blockCount of [0, 1, 5, 20]) {
      const { definition } = buildSeedContent({
        blockCount,
        blockTypes: ['timeline', 'gallery', 'custom'],
      })
      const result = validateTemplateDefinition({
        name: 'X',
        description: '',
        definition,
      })
      expect(result.ok).toBe(true)
      expect(definition.blocks).toHaveLength(blockCount)
    }
  })

  it('defaults to Text Blocks and applies blockTypes by position', () => {
    const { definition } = buildSeedContent({
      blockCount: 3,
      blockTypes: ['gallery'],
    })
    expect(definition.blocks.map((b) => b.type)).toEqual([
      'gallery',
      'text',
      'text',
    ])
  })

  it('puts the script on the chosen Block only', () => {
    const { definition, checkResult } = buildSeedContent({
      blockCount: 2,
      scriptErrorOnBlock: 0,
    })
    expect(definition.blocks.map((b) => b.script !== '')).toEqual([true, false])
    expect(Object.keys(checkResult)).toEqual(['blocks.0.script'])
  })

  it('rejects out-of-range counts and indexes', () => {
    expect(() => buildSeedContent({ blockCount: 21 })).toThrow(RangeError)
    expect(() => buildSeedContent({ blockCount: -1 })).toThrow(RangeError)
    expect(() =>
      buildSeedContent({ blockCount: 1, scriptErrorOnBlock: 1 }),
    ).toThrow(RangeError)
  })
})
