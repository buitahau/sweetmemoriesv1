import { createFileRoute } from '@tanstack/react-router'

export const Route = createFileRoute('/admin/templates/$templateId/blocks/')({
  component: () => (
    <h1 className="font-display text-2xl font-bold">Add your first Block</h1>
  ),
})
