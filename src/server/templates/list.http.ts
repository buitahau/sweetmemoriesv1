import { listTemplates } from './list'

const noStore = { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' }

/**
 * HTTP adapter for the admin Template list: `GET /api/admin/templates`. Auth is
 * enforced by listTemplates (requireAdmin): 401 signed out, 403 without the admin
 * role, both thrown as Responses. Any other failure is a bare 500 with no detail.
 */
export async function templateListGet(request: Request): Promise<Response> {
  try {
    const items = await listTemplates(request)
    return Response.json(items, { headers: noStore })
  } catch (error) {
    if (error instanceof Response) return error
    return new Response(JSON.stringify({ error: 'Internal Server Error' }), {
      status: 500,
      headers: { ...noStore, 'Content-Type': 'application/json' },
    })
  }
}

/** Any method other than GET. */
export function templateListMethodNotAllowed(): Response {
  return new Response(null, {
    status: 405,
    headers: { ...noStore, Allow: 'GET' },
  })
}
