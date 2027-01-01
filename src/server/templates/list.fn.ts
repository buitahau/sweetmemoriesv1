import { createServerFn } from '@tanstack/react-start'

/**
 * Admin-only server function listing Templates. Server-only code is imported inside
 * the handler on purpose (see admin.fn.ts): a static import leaks into the client
 * bundle and breaks `pnpm build`. Do not hoist these imports.
 */
export const getTemplateList = createServerFn({ method: 'GET' }).handler(
  async () => {
    const { getRequest, setResponseHeader } =
      await import('@tanstack/react-start/server')
    const { listTemplates } = await import('./list')
    return listTemplates(getRequest(), (name, value) =>
      setResponseHeader(name, value),
    )
  },
)
