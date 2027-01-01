import { createFileRoute } from '@tanstack/react-router'

export const Route = createFileRoute('/admin/templates/$templateId/wrapper')({
  component: () => <h1 className="font-display text-2xl font-bold">Wrapper</h1>,
})
