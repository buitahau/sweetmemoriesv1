import { createFileRoute } from '@tanstack/react-router'
import { TemplateWizard } from '../../../../components/template-wizard'

function NewDetails() {
  return (
    <TemplateWizard template={null} current={{ kind: 'details' }}>
      <h1 className="font-display text-2xl font-bold">Details</h1>
    </TemplateWizard>
  )
}

export const Route = createFileRoute('/admin/templates/new/details')({
  component: NewDetails,
})
