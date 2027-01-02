import { describe, expect, it } from 'vitest'
import { markupHints } from './markup-hint'

describe('markupHints', () => {
  it('lists text and longText as element-text placeholders', () => {
    const hints = markupHints([
      { name: 'title', type: 'text' },
      { name: 'story', type: 'longText' },
    ])
    expect(hints.map((h) => h.placeholder)).toEqual(['{{title}}', '{{story}}'])
    expect(hints.every((h) => h.where.includes('element text'))).toBe(true)
  })

  it('lists .url and .alt for photo fields', () => {
    const hints = markupHints([{ name: 'hero', type: 'photo' }])
    expect(hints.map((h) => h.placeholder)).toEqual([
      '{{hero.url}}',
      '{{hero.alt}}',
    ])
    expect(hints[0].where).toContain('src')
    expect(hints[1].where).toContain('alt')
  })

  it('skips fields without a name and returns [] for no fields', () => {
    expect(markupHints([{ name: '', type: 'text' }])).toEqual([])
    expect(markupHints([])).toEqual([])
  })

  it('skips invalid names and repeated names', () => {
    const hints = markupHints([
      { name: 'title', type: 'text' },
      { name: 'title', type: 'text' },
      { name: 'Title!', type: 'text' },
    ])
    expect(hints.map((h) => h.placeholder)).toEqual(['{{title}}'])
  })
})
