import { createFileRoute, redirect } from '@tanstack/react-router'
import { getTemplateForWizard } from '../../../../../server/templates/save.fn'

export const Route = createFileRoute('/admin/templates/$templateId/blocks/')({
  // "Add your first Block" only exists while there are no Blocks; otherwise open the first one.
  loader: async ({ params, parentMatchPromise }) => {
    const parent = await parentMatchPromise
    // Blocks may have been added or removed in this wizard since the layout loaded.
    const fresh = await getTemplateForWizard({ data: params.templateId })
    const first = (fresh ?? parent.loaderData)?.definition.blocks[0]
    if (first) {
      throw redirect({
        to: '/admin/templates/$templateId/blocks/$blockId',
        params: { templateId: params.templateId, blockId: first.id },
        replace: true,
      })
    }
  },
  component: () => (
    <h1 className="font-display text-2xl font-bold">Add your first Block</h1>
  ),
})
