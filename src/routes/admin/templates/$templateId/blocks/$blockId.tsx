import { createFileRoute, notFound } from '@tanstack/react-router'
import { getTemplateForWizard } from '../../../../../server/templates/save.fn'
import { TemplateBlockStep } from '../../../../../components/template-block-step'

function BlockStep() {
  const { blockId } = Route.useParams()
  return <TemplateBlockStep blockId={blockId} />
}

type LoaderArgs = {
  params: { templateId: string; blockId: string }
  parentMatchPromise: Promise<{
    loaderData?: { definition: { blocks: { id: string }[] } } | null
  }>
}

// An unknown block id gives the not-found page.
export async function blockLoader({ params, parentMatchPromise }: LoaderArgs) {
  const parent = await parentMatchPromise
  const known = (blocks: { id: string }[] = []) =>
    blocks.some((b) => b.id === params.blockId)
  if (known(parent.loaderData?.definition.blocks)) return null
  // The Template loaded with the layout may predate a Block added in this wizard
  // (saved, then opened), so check the stored Template before giving a 404.
  const fresh = await getTemplateForWizard({ data: params.templateId })
  if (!known(fresh?.definition.blocks)) throw notFound()
  return null
}

export const Route = createFileRoute(
  '/admin/templates/$templateId/blocks/$blockId',
)({
  // An unknown block id gives the not-found page.
  loader: blockLoader,
  component: BlockStep,
})
