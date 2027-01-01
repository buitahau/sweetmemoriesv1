import { createFileRoute } from '@tanstack/react-router'
import {
  templateListGet,
  templateListMethodNotAllowed,
} from '../../../server/templates/list.http'

export const Route = createFileRoute('/api/admin/templates')({
  server: {
    handlers: {
      GET: ({ request }) => templateListGet(request),
      POST: () => templateListMethodNotAllowed(),
      PUT: () => templateListMethodNotAllowed(),
      PATCH: () => templateListMethodNotAllowed(),
      DELETE: () => templateListMethodNotAllowed(),
      OPTIONS: () => templateListMethodNotAllowed(),
    },
  },
})
