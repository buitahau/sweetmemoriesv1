import { createFileRoute } from '@tanstack/react-router'

export const Route = createFileRoute('/admin/templates/$templateId/details')({
  component: () => <h1 className="font-display text-2xl font-bold">Details</h1>,
})
