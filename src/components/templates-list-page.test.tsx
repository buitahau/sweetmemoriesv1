import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import type { TemplateListItem } from '../server/templates/list'
import { TemplatesListPage } from './templates-list-page'

const item = (o: Partial<TemplateListItem>): TemplateListItem => ({
  id: 't1',
  name: 'Garden Party',
  status: 'draft',
  blockCount: 3,
  updatedAt: '2026-05-01T10:00:00.000Z',
  ...o,
})
const render = (templates: TemplateListItem[]) =>
  renderToStaticMarkup(<TemplatesListPage templates={templates} />)

describe('TemplatesListPage', () => {
  it('renders rows in the given order with name, badge, count and date', () => {
    const html = render([
      item({}),
      item({ id: 't2', name: 'First Day', status: 'approved', blockCount: 5 }),
    ])
    expect(html.indexOf('Garden Party')).toBeLessThan(html.indexOf('First Day'))
    expect(html).toContain('Draft')
    expect(html).toContain('Approved')
    expect(html).toMatch(/<td[^>]*>5<\/td>/)
    expect(html).toContain('1 May 2026')
    expect(html).toContain('dateTime="2026-05-01T10:00:00.000Z"')
  })

  it('labels every status', () => {
    const html = render([
      item({ id: 'a', status: 'draft' }),
      item({ id: 'b', status: 'in_review' }),
      item({ id: 'c', status: 'approved' }),
      item({ id: 'd', status: 'rejected' }),
    ])
    expect(html).toContain('Draft')
    expect(html).toContain('Approved')
    expect(html).toContain('In review')
    expect(html).toContain('Rejected')
  })

  it('shows the empty state with a New template link', () => {
    const html = render([])
    expect(html).toContain('No templates yet')
    expect(html).not.toContain('<table')
    expect(html.match(/New template/g)).toHaveLength(1)
    expect(html).toContain('href="/admin/templates/new/details"')
  })

  it('shows New template in the header when there are rows', () => {
    const html = render([item({})])
    expect(html).toContain('href="/admin/templates/new/details"')
  })

  it('renders a malicious name as literal text', () => {
    const name = '<img src=x onerror=alert(1)>'
    const html = render([item({ name })])
    expect(html).not.toContain('<img')
    expect(html).toContain('&lt;img src=x onerror=alert(1)&gt;')
  })

  it.each([
    ['draft', 'Edit'],
    ['rejected', 'Edit'],
    ['in_review', 'View'],
    ['approved', 'View'],
  ] as const)('%s shows %s', (status, label) => {
    const html = render([item({ status })])
    expect(html).toContain(`>${label}</a>`)
    expect(html).toContain('href="/admin/templates/t1/details"')
    expect(html).not.toContain(label === 'Edit' ? '>View</a>' : '>Edit</a>')
  })

  it('does not render fields beyond the list item', () => {
    const html = render([
      { ...item({}), createdBy: 'u1', email: 'bob@example.com' } as never,
    ])
    expect(html).not.toContain('bob@example.com')
    expect(html).not.toContain('u1')
  })
})
