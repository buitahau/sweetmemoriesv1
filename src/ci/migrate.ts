// Applies the committed SQL migrations (drizzle/) with the owner role. Run: node src/ci/migrate.ts
// Unlike `drizzle-kit migrate`, it prints the underlying error (message, code, detail) and retries
// transient failures, so a failing deploy-dev migrate step can be diagnosed from the CI log.
// Never prints the connection string.

import { neon } from '@neondatabase/serverless'
import { drizzle } from 'drizzle-orm/neon-http'
import { migrate } from 'drizzle-orm/neon-http/migrator'
import { pathToFileURL } from 'node:url'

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

async function main(): Promise<void> {
  const url = process.env.DATABASE_MIGRATE_URL
  if (!url) throw new Error('DATABASE_MIGRATE_URL is not set.')
  console.log('applying migrations...')
  await runWithRetry(() => migrate(drizzle(neon(url)), { migrationsFolder: './drizzle' }))
  console.log('migrations applied')
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(() => {
    process.exit(1)
  })
}
