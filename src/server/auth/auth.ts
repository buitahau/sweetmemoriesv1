import { betterAuth } from 'better-auth'
import { drizzleAdapter } from 'better-auth/adapters/drizzle'
import { getDb } from '../db'
import * as schema from '../db/schema'
import { USER_ROLES } from '../db/schema/auth'
import { GOOGLE_SCOPES, type AuthConfig } from './config'

/**
 * Better Auth options. Cookies are host-only: cross-subdomain cookies stay off and
 * no cookie `domain` is set (rule 1, ADR 0008). `trustedOrigins` is exactly the app origin.
 */
export function buildAuthOptions(
  config: AuthConfig,
  db: Parameters<typeof drizzleAdapter>[0],
) {
  return {
    baseURL: config.baseURL,
    secret: config.secret,
    trustedOrigins: [config.baseURL],
    // A tampered/invalid OAuth state cannot carry errorCallbackURL; send it to the login page, not /api/auth/error.
    onAPIError: { errorURL: `${config.baseURL}/sign-in` },
    database: drizzleAdapter(db, { provider: 'pg', schema }),
    socialProviders: {
      google: {
        clientId: config.googleClientId,
        clientSecret: config.googleClientSecret,
        scope: GOOGLE_SCOPES,
        disableDefaultScope: true,
      },
    },
    // `role` is read back on the session user but can never be set from input (ADR 0010).
    user: {
      additionalFields: {
        role: {
          // Typed from USER_ROLES so `session.user.role` is 'user' | 'admin', not string.
          type: [...USER_ROLES],
          required: false,
          defaultValue: 'user' as const,
          input: false,
        },
      },
    },
    advanced: {
      crossSubDomainCookies: { enabled: false },
      useSecureCookies: config.baseURL.startsWith('https://'),
    },
  }
}

/** Builds the auth instance for this request (no module-level state on Workers). */
export function createAuth(config: AuthConfig) {
  return betterAuth(buildAuthOptions(config, getDb()))
}
