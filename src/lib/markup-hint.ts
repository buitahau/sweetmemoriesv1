// Pure helper for the custom Block markup editor hint (ADR 0012): which placeholders
// the fields offer and where each may appear. No I/O, no React.
import { FIELD_NAME_PATTERN } from '../server/templates/definition'
import type { TemplateField } from '../server/templates/definition'

export type PlaceholderHint = { placeholder: string; where: string }

/** Placeholders for the given fields, with the positions ADR 0012 allows. Invalid and repeated names are skipped, since Save rejects them. */
export function markupHints(
  fields: Pick<TemplateField, 'name' | 'type'>[],
): PlaceholderHint[] {
  const out: PlaceholderHint[] = []
  const seen = new Set<string>()
  for (const f of fields) {
    if (!FIELD_NAME_PATTERN.test(f.name) || seen.has(f.name)) continue
    seen.add(f.name)
    if (f.type === 'photo') {
      out.push({
        placeholder: `{{${f.name}.url}}`,
        where: 'only as the whole value of a double-quoted src on an <img>',
      })
      out.push({
        placeholder: `{{${f.name}.alt}}`,
        where: 'only inside a double-quoted alt on an <img>',
      })
    } else {
      out.push({
        placeholder: `{{${f.name}}}`,
        where: 'in element text only',
      })
    }
  }
  return out
}
