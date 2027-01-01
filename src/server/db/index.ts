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

type FetchEndpoint = (
  host: string,
  port: number | string,
  options?: { jwtAuth?: boolean },
) => string

// Captured once, before we override it: the driver default rewrites the host to `api.<region>...` (or `apiauth.`).
const driverFetchEndpoint = neonConfig.fetchEndpoint as FetchEndpoint

/**
 * Where the Neon HTTP driver sends queries. A local Postgres (localhost, 127.0.0.1) only speaks the wire protocol, so
 * it is reached through a local Neon HTTP proxy on port 4444 (docs/infra/local-development.md); every other host is
 * delegated, with all its arguments, to the driver default.
 */
export function neonFetchEndpoint(
  host: string,
  port?: number | string,
  options?: { jwtAuth?: boolean },
): string {
  if (LOCAL_HOSTS.has(host)) return `http://${host}:${LOCAL_PROXY_PORT}/sql`
  return driverFetchEndpoint(host, port as number | string, options)
}

neonConfig.fetchEndpoint = neonFetchEndpoint

export function getDb() {
  const url = process.env.DATABASE_URL
  if (!url) {
    throw new Error(
      'DATABASE_URL is not set. Set it in .env locally or as a Worker secret.',
    )
  }
  return drizzle(neon(url))
}

export type Db = ReturnType<typeof getDb>
