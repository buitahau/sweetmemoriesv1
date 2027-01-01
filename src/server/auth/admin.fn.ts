import { createServerFn } from '@tanstack/react-start'

/**
 * Server function for the `/admin` layout route. Server-only code is imported inside
 * the handler on purpose (see dashboard.fn.ts): a static import leaks into the client
 * bundle and breaks `pnpm build`. Do not hoist these imports.
 */
export const getAdminAccess = createServerFn({ method: 'GET' }).handler(
  async () => {
    const { getRequest, setResponseHeader } =
      await import('@tanstack/react-start/server')
    const { loadAdminAccess } = await import('./admin')
    return loadAdminAccess(getRequest(), (name, value) =>
      setResponseHeader(name, value),
    )
  },
)
