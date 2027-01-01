import { eq } from 'drizzle-orm'
import { getDb } from '../db'
import { user } from '../db/schema/auth'
import { getSession } from './session'

/** Outcome of the admin check: no session, signed in without the admin role, or an Admin. */
export type AdminAccess = 'anonymous' | 'forbidden' | 'admin'

/** Reads the role fresh from the database (never from the session); true only for role admin. */
export async function isAdminUser(userId: string): Promise<boolean> {
  const rows = await getDb()
    .select({ role: user.role })
    .from(user)
    .where(eq(user.id, userId))
    .limit(1)
  return rows[0]?.role === 'admin'
}

async function resolve(
  request: Request,
): Promise<{ access: AdminAccess; userId?: string }> {
  const session = await getSession(request)
  if (!session) return { access: 'anonymous' }
  return {
    access: (await isAdminUser(session.user.id)) ? 'admin' : 'forbidden',
    userId: session.user.id,
  }
}

/**
 * Resolves the caller's access. The role is read fresh from the database on every
 * call (never from the session or its cookie cache), so a revoked Admin loses access
 * on the next request (ADR 0010).
 */
export async function resolveAdminAccess(
  request: Request,
): Promise<AdminAccess> {
  return (await resolve(request)).access
}

function errorResponse(status: number, error: string) {
  return new Response(JSON.stringify({ error }), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
    },
  })
}

/**
 * Guard for admin server functions: resolves with the Admin's user id, or throws a
 * Response (401 when signed out, 403 when signed in without the admin role).
 */
export async function requireAdmin(
  request: Request,
): Promise<{ userId: string }> {
  const { access, userId } = await resolve(request)
  if (access === 'anonymous') throw errorResponse(401, 'Unauthorized')
  if (access !== 'admin' || !userId) throw errorResponse(403, 'Forbidden')
  return { userId }
}

/**
 * Access for the `/admin` layout route. Marks the response `no-store` and
 * `X-Robots-Tag: noindex` first, so neither the page, its redirect nor its 404 is
 * cached or indexed.
 */
export async function loadAdminAccess(
  request: Request,
  setHeader: (name: string, value: string) => void,
): Promise<AdminAccess> {
  setHeader('Cache-Control', 'no-store')
  setHeader('X-Robots-Tag', 'noindex')
  return resolveAdminAccess(request)
}
