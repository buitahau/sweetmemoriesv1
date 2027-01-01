import { createFileRoute } from '@tanstack/react-router'
import { TemplateDetailsStep } from '../../../../components/template-details-step'
import { TemplateWizard } from '../../../../components/template-wizard'

function NewDetails() {
  return (
    <TemplateWizard template={null} current={{ kind: 'details' }}>
      <TemplateDetailsStep />
    </TemplateWizard>
  )
}

export const Route = createFileRoute('/admin/templates/new/details')({
  component: NewDetails,
})
