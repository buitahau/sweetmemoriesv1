import { neon, neonConfig } from '@neondatabase/serverless'
import { drizzle } from 'drizzle-orm/neon-http'

/**
 * Builds a database client for the current request.
 *
 * Reads `process.env.DATABASE_URL` on every call: on Workers there is no
 * module-level connection, and the binding is only available at request time
 * (ADR 0007). Never log or echo the connection string.
 */
/** True when a database connection string is configured (never exposes the value). */
export function isDbConfigured(): boolean {
  return Boolean(process.env.DATABASE_URL?.trim())
}

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]', '::1'])
const LOCAL_PROXY_PORT = 4444

/**
 * Where the Neon HTTP driver sends queries. A local Postgres (localhost, 127.0.0.1) only speaks the wire protocol, so
 * it is reached through a local Neon HTTP proxy on port 4444 (docs/infra/local-development.md); every other host keeps
 * the driver default (https://<host>/sql).
 */
export function neonFetchEndpoint(host: string): string {
  if (LOCAL_HOSTS.has(host)) return `http://${host}:${LOCAL_PROXY_PORT}/sql`
  return `https://${host}/sql`
}

export function getDb() {
  const url = process.env.DATABASE_URL
  if (!url) {
    throw new Error(
      'DATABASE_URL is not set. Set it in .env locally or as a Worker secret.',
    )
  }
  neonConfig.fetchEndpoint = neonFetchEndpoint
  return drizzle(neon(url))
}

export type Db = ReturnType<typeof getDb>
