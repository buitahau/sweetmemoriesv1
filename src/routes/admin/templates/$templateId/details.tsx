import { createFileRoute } from '@tanstack/react-router'
import { TemplateDetailsStep } from '../../../../components/template-details-step'

export const Route = createFileRoute('/admin/templates/$templateId/details')({
  component: TemplateDetailsStep,
})
