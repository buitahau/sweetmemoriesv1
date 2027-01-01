import type { TemplateListItem } from '../server/templates/list'

type Status = TemplateListItem['status']

const focus =
  'focus-visible:outline-3 focus-visible:outline-offset-4 focus-visible:outline-link'

export const STATUS_LABELS: Record<Status, string> = {
  draft: 'Draft',
  in_review: 'In review',
  approved: 'Approved',
  rejected: 'Rejected',
}

const STATUS_CLASSES: Record<Status, string> = {
  draft: 'bg-card-butter',
  in_review: 'bg-card-sky',
  approved: 'bg-card-mint',
  rejected: 'bg-pink-100',
}

/** Only draft and rejected Templates open editable; the others are read-only. */
export function isEditable(status: Status): boolean {
  return status === 'draft' || status === 'rejected'
}

// UTC keeps server render and hydration identical; an admin far from UTC may
// see a date one day off. Acceptable for an admin tool.
const dateFormat = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
})

export function formatUpdated(iso: string): string {
  const date = new Date(iso)
  return Number.isNaN(date.getTime()) ? '' : dateFormat.format(date)
}

/**
 * Admin Templates list. Renders only the list item fields (no email or User id).
 * Names are rendered as React text children, so markup in a name stays literal.
 */
export function TemplatesListPage({
  templates,
}: {
  templates: TemplateListItem[]
}) {
  const newButton = (
    <a
      href="/admin/templates/new/details"
      className={`text-ink bg-pink-button inline-flex min-h-[44px] items-center rounded-full px-6 font-bold ${focus}`}
    >
      New template
    </a>
  )
  return (
    <main className="bg-cream text-ink font-body min-h-screen px-4 py-8 text-[17px] leading-[1.55] md:px-8">
      <div className="mx-auto flex max-w-4xl flex-col gap-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h1 className="font-display text-3xl font-bold">Templates</h1>
          {templates.length > 0 ? newButton : null}
        </div>
        {templates.length === 0 ? (
          <div className="flex flex-col items-start gap-4 rounded-2xl bg-white p-6">
            <p>No templates yet</p>
            {newButton}
          </div>
        ) : (
          <div className="overflow-x-auto rounded-2xl bg-white">
            <table className="w-full text-left text-base">
              <caption className="sr-only">Templates</caption>
              <thead>
                <tr className="border-pink-edge border-b">
                  <th scope="col" className="px-4 py-3">
                    Name
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Status
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Blocks
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Updated
                  </th>
                  <th scope="col" className="px-4 py-3">
                    <span className="sr-only">Action</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {templates.map((t) => (
                  <tr
                    key={t.id}
                    className="border-pink-edge border-b last:border-b-0"
                  >
                    <th
                      scope="row"
                      className="px-4 py-3 font-bold [overflow-wrap:anywhere]"
                    >
                      {t.name}
                    </th>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-block rounded-full px-3 py-0.5 text-sm font-bold ${STATUS_CLASSES[t.status]}`}
                      >
                        {STATUS_LABELS[t.status]}
                      </span>
                    </td>
                    <td className="px-4 py-3">{t.blockCount}</td>
                    <td className="px-4 py-3">
                      <time dateTime={t.updatedAt}>
                        {formatUpdated(t.updatedAt)}
                      </time>
                    </td>
                    <td className="px-4 py-3">
                      <a
                        href={`/admin/templates/${encodeURIComponent(t.id)}/details`}
                        aria-label={`${isEditable(t.status) ? 'Edit' : 'View'} ${t.name}`}
                        className={`text-link font-bold underline underline-offset-4 ${focus}`}
                      >
                        {isEditable(t.status) ? 'Edit' : 'View'}
                      </a>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </main>
  )
}

export function TemplatesListError() {
  return (
    <main className="bg-cream text-ink font-body min-h-screen px-4 py-8 text-[17px]">
      <div className="mx-auto max-w-4xl">
        <h1 className="font-display text-3xl font-bold">Templates</h1>
        <p role="alert" className="mt-4">
          Could not load templates. Try again later.
        </p>
      </div>
    </main>
  )
}
