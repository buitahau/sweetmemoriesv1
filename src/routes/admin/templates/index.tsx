import { createFileRoute } from '@tanstack/react-router'
import {
  TemplatesListError,
  TemplatesListPage,
} from '../../../components/templates-list-page'
import { getTemplateList } from '../../../server/templates/list.fn'

function TemplatesRoute() {
  const templates = Route.useLoaderData()
  return <TemplatesListPage templates={templates} />
}

export const Route = createFileRoute('/admin/templates/')({
  loader: () => getTemplateList(),
  component: TemplatesRoute,
  errorComponent: TemplatesListError,
})
