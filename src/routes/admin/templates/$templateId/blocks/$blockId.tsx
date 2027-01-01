import { createFileRoute, notFound } from '@tanstack/react-router'

function BlockStep() {
  const { name } = Route.useLoaderData()
  return <h1 className="font-display text-2xl font-bold">{name}</h1>
}

export const Route = createFileRoute(
  '/admin/templates/$templateId/blocks/$blockId',
)({
  // An unknown block id gives the not-found page.
  loader: async ({ params, parentMatchPromise }) => {
    const parent = await parentMatchPromise
    const blocks = parent.loaderData?.definition.blocks ?? []
    const block = blocks.find((b) => b.id === params.blockId)
    if (!block) throw notFound()
    return { name: block.name }
  },
  component: BlockStep,
})
