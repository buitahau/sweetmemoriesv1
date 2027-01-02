import { createFileRoute, redirect } from '@tanstack/react-router'
import { getTemplateForWizard } from '../../../../../server/templates/save.fn'

type LoaderArgs = {
  params: { templateId: string }
  parentMatchPromise: Promise<{
    loaderData?: { definition: { blocks: { id: string }[] } } | null
  }>
}

// "Add your first Block" only exists while there are no Blocks; otherwise open the first one.
// Blocks may have been added or removed in this wizard since the layout loaded, so the stored
// Template is fetched again (one extra round trip per visit, traded for never opening a stale Block).
export async function indexLoader({ params, parentMatchPromise }: LoaderArgs) {
  const parent = await parentMatchPromise
  const fresh = await getTemplateForWizard({ data: params.templateId })
  const first = (fresh ?? parent.loaderData)?.definition.blocks[0]
  if (first) {
    throw redirect({
      to: '/admin/templates/$templateId/blocks/$blockId',
      params: { templateId: params.templateId, blockId: first.id },
      replace: true,
    })
  }
}

export const Route = createFileRoute('/admin/templates/$templateId/blocks/')({
  // "Add your first Block" only exists while there are no Blocks; otherwise open the first one.
  loader: indexLoader,
  component: () => (
    <h1 className="font-display text-2xl font-bold">Add your first Block</h1>
  ),
})
