import { Outlet, createFileRoute, notFound } from '@tanstack/react-router'
import { useLocation } from '@tanstack/react-router'
import { TemplateWizard } from '../../../../components/template-wizard'
import { parseStep } from '../../../../lib/wizard-steps'
import { getTemplateForWizard } from '../../../../server/templates/save.fn'

function WizardLayout() {
  const template = Route.useLoaderData()
  const pathname = useLocation({ select: (l) => l.pathname })
  const current = parseStep(pathname) ?? { kind: 'details' as const }
  return (
    <TemplateWizard key={template.id} template={template} current={current}>
      <Outlet />
    </TemplateWizard>
  )
}

export const Route = createFileRoute('/admin/templates/$templateId')({
  // A malformed or unknown id gives the not-found page (loader returns null).
  loader: async ({ params }) => {
    const template = await getTemplateForWizard({ data: params.templateId })
    if (!template) throw notFound()
    return template
  },
  component: WizardLayout,
})
