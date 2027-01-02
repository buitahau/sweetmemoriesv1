// Applies the committed SQL migrations (./drizzle) with the owner role. Run: node scripts/migrate.ts (pnpm db:migrate)
// Replaces `drizzle-kit migrate`, which failed with a bare exit 1 in deploy-dev. This script prints the underlying
// error (message, code, detail) and retries. Every pending migration and its bookkeeping row run in ONE Neon HTTP
// transaction, so a failed or interrupted attempt leaves nothing half applied and a retry is safe.
// Reads DATABASE_MIGRATE_URL, falling back to DATABASE_URL (like drizzle.config.ts), and loads .env when present.
// Never prints the connection string. Lives outside src/ because src/ must not reference DATABASE_URL.

import { neon } from '@neondatabase/serverless'
import { readMigrationFiles } from 'drizzle-orm/migrator'
import { pathToFileURL } from 'node:url'

export const MIGRATIONS_FOLDER = './drizzle'

export function describeError(err: unknown): string {
  const parts: Array<string> = []
  let cur: unknown = err
  for (let depth = 0; cur && depth < 5; depth++) {
    const e = cur as { name?: string; message?: string; code?: string; detail?: string; cause?: unknown }
    const fields = [e.name, e.message, e.code && `code=${e.code}`, e.detail && `detail=${e.detail}`]
    parts.push(fields.filter(Boolean).join(' '))
    cur = e.cause
  }
  return parts.join(' <- caused by: ') || String(err)
}

export async function runWithRetry(
  run: () => Promise<void>,
  opts: { attempts?: number; delayMs?: number; log?: (line: string) => void; sleep?: (ms: number) => Promise<void> } = {},
): Promise<void> {
  const { attempts = 3, delayMs = 2000, log = console.error, sleep = (ms) => new Promise((r) => setTimeout(r, ms)) } = opts
  for (let attempt = 1; ; attempt++) {
    try {
      await run()
      return
    } catch (err) {
      log(`migrate attempt ${attempt}/${attempts} failed: ${describeError(err)}`)
      if (attempt >= attempts) throw err
      await sleep(delayMs * attempt)
    }
  }
}

export type Migration = { sql: Array<string>; hash: string; folderMillis: number }
type Query = { query: (text: string, params?: Array<unknown>) => unknown }
export type MigrateSql = Query & {
  transaction: (fn: (txn: Query) => Array<unknown>) => Promise<unknown>
} & ((text: TemplateStringsArray) => Promise<Array<Record<string, unknown>>>)

export function resolveUrl(env: Record<string, string | undefined>): string {
  const url = env.DATABASE_MIGRATE_URL || env.DATABASE_URL
  if (!url) throw new Error('Neither DATABASE_MIGRATE_URL nor DATABASE_URL is set.')
  return url
}

// Same bookkeeping as drizzle's migrator (drizzle.__drizzle_migrations), so it stays compatible with drizzle-kit.
export async function applyMigrations(sql: MigrateSql, migrations: Array<Migration>): Promise<number> {
  await sql`CREATE SCHEMA IF NOT EXISTS drizzle`
  await sql`CREATE TABLE IF NOT EXISTS drizzle.__drizzle_migrations (id SERIAL PRIMARY KEY, hash text NOT NULL, created_at bigint)`
  const last = (await sql`select created_at from drizzle.__drizzle_migrations order by created_at desc limit 1`)[0]
  const pending = migrations.filter((m) => !last || Number(last.created_at) < m.folderMillis)
  if (pending.length === 0) return 0
  await sql.transaction((txn) =>
    pending.flatMap((m) => [
      ...m.sql.map((stmt) => txn.query(stmt)),
      txn.query('insert into drizzle.__drizzle_migrations ("hash", "created_at") values ($1, $2)', [m.hash, m.folderMillis]),
    ]),
  )
  return pending.length
}

export async function main(
  env: Record<string, string | undefined> = process.env,
  deps: { connect?: (url: string) => MigrateSql; read?: (folder: string) => Array<Migration>; retry?: typeof runWithRetry } = {},
): Promise<void> {
  const { connect = (url) => neon(url) as unknown as MigrateSql, read = (f) => readMigrationFiles({ migrationsFolder: f }), retry = runWithRetry } = deps
  const url = resolveUrl(env)
  const migrations = read(MIGRATIONS_FOLDER)
  console.log('applying migrations...')
  const sql = connect(url)
  await retry(async () => {
    await applyMigrations(sql, migrations)
  })
  console.log('migrations applied')
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    process.loadEnvFile('.env')
  } catch {
    // no .env file: rely on the process environment
  }
  main().catch((err) => {
    console.error(`migrate failed: ${describeError(err)}`)
    process.exit(1)
  })
}
