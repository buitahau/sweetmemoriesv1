import { createFileRoute } from '@tanstack/react-router'
import { TemplateWrapperStep } from '../../../../components/template-wrapper-step'

export const Route = createFileRoute('/admin/templates/$templateId/wrapper')({
  component: TemplateWrapperStep,
})
