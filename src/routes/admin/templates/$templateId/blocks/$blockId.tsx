import { createFileRoute, notFound } from '@tanstack/react-router'
import { TemplateBlockStep } from '../../../../../components/template-block-step'

function BlockStep() {
  const { blockId } = Route.useParams()
  return <TemplateBlockStep blockId={blockId} />
}

export const Route = createFileRoute(
  '/admin/templates/$templateId/blocks/$blockId',
)({
  // An unknown block id gives the not-found page.
  loader: async ({ params, parentMatchPromise }) => {
    const parent = await parentMatchPromise
    const blocks = parent.loaderData?.definition.blocks ?? []
    if (!blocks.some((b) => b.id === params.blockId)) throw notFound()
    return null
  },
  component: BlockStep,
})
