import { createServerFn } from '@tanstack/react-start'

/**
 * Admin-only server functions for the Template wizard. Server-only code is imported
 * inside the handlers on purpose (see list.fn.ts): a static import leaks into the
 * client bundle and breaks `pnpm build`. Do not hoist these imports.
 */
export const saveTemplateDraftFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => data)
  .handler(async ({ data }) => {
    const { getRequest, setResponseHeader } =
      await import('@tanstack/react-start/server')
    const { saveTemplateDraft } = await import('./save')
    return saveTemplateDraft(getRequest(), data, (name, value) =>
      setResponseHeader(name, value),
    )
  })

export const getTemplateForWizard = createServerFn({ method: 'GET' })
  .validator((data: unknown) => String(data))
  .handler(async ({ data }) => {
    const { getRequest, setResponseHeader } =
      await import('@tanstack/react-start/server')
    const { loadTemplateForWizard } = await import('./save')
    return loadTemplateForWizard(getRequest(), data, (name, value) =>
      setResponseHeader(name, value),
    )
  })

export const submitTemplateForReviewFn = createServerFn({ method: 'POST' })
  .validator((data: unknown) => data)
  .handler(async ({ data }) => {
    const { getRequest, setResponseHeader } =
      await import('@tanstack/react-start/server')
    const { submitTemplateForReview } = await import('./submit')
    return submitTemplateForReview(getRequest(), data, (name, value) =>
      setResponseHeader(name, value),
    )
  })
