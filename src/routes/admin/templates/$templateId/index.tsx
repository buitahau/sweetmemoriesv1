import { createFileRoute, redirect } from '@tanstack/react-router'

// `/admin/templates/<id>` has no step of its own: open Details.
export const Route = createFileRoute('/admin/templates/$templateId/')({
  beforeLoad: ({ params }) => {
    throw redirect({
      to: '/admin/templates/$templateId/details',
      params: { templateId: params.templateId },
      replace: true,
    })
  },
})
