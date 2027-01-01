import { readFileSync } from 'node:fs'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import type { TemplateListItem } from '../server/templates/list'
import { TemplatesListPage } from './templates-list-page'

const css = readFileSync(new URL('../styles.css', import.meta.url), 'utf8')

function token(name: string): string {
  const m = css.match(new RegExp(`--color-${name}:\\s*(#[0-9a-fA-F]{6});`))
  if (!m) throw new Error(`missing token ${name}`)
  return m[1]
}

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

const statuses = ['draft', 'in_review', 'approved', 'rejected'] as const
const templates: TemplateListItem[] = statuses.map((status, i) => ({
  id: `t${i}`,
  name: `Template ${i}`,
  status,
  blockCount: i,
  updatedAt: '2026-05-01T10:00:00.000Z',
}))
const html = renderToStaticMarkup(<TemplatesListPage templates={templates} />)

describe('TemplatesListPage accessibility', () => {
  it('has exactly one h1', () => {
    expect(html.match(/<h1[\s>]/g)).toHaveLength(1)
  })

  it('has a table caption and column headers', () => {
    expect(html).toMatch(/<caption[^>]*>Templates<\/caption>/)
    expect(html.match(/<th scope="col"/g)).toHaveLength(5)
  })

  it('uses a row header for each Template name', () => {
    expect(html.match(/<th scope="row"/g)).toHaveLength(templates.length)
  })

  it('gives every action link a unique accessible name', () => {
    const names = [...html.matchAll(/aria-label="([^"]+)"/g)].map((m) => m[1])
    expect(names).toHaveLength(templates.length)
    expect(new Set(names).size).toBe(names.length)
  })

  it.each(['card-butter', 'card-sky', 'card-mint', 'pink-100'])(
    'badge background %s has AA contrast against ink',
    (bg) => {
      expect(contrast(token('ink'), token(bg))).toBeGreaterThanOrEqual(4.5)
    },
  )
})
