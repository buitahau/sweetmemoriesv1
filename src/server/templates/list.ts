import { desc, sql } from 'drizzle-orm'
import { requireAdmin } from '../auth/admin'
import { getDb } from '../db'
import { template, type TemplateStatus } from '../db/schema/template'

/** The only fields the Templates list uses. Never `created_by`, an email or a User id. */
export type TemplateListItem = {
  id: string
  name: string
  status: TemplateStatus
  blockCount: number
  /** ISO 8601 timestamp. */
  updatedAt: string
}

/**
 * All Templates for the admin list, most recently updated first. Throws a 401/403
 * Response (via requireAdmin) before touching the template table unless the caller
 * is an Admin. Selects an explicit column list so no other column can leak.
 */
export async function listTemplates(
  request: Request,
  setHeader?: (name: string, value: string) => void,
): Promise<TemplateListItem[]> {
  setHeader?.('Cache-Control', 'no-store')
  setHeader?.('X-Robots-Tag', 'noindex')
  await requireAdmin(request)
  const rows = await getDb()
    .select({
      id: template.id,
      name: template.name,
      status: template.status,
      blockCount: sql<number>`coalesce(jsonb_array_length(${template.definition}->'blocks'), 0)::int`,
      updatedAt: template.updatedAt,
    })
    .from(template)
    .orderBy(desc(template.updatedAt), desc(template.id))
  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    status: row.status,
    blockCount: Number(row.blockCount),
    updatedAt: new Date(row.updatedAt).toISOString(),
  }))
}
