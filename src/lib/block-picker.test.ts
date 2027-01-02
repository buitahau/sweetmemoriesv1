import { describe, expect, it } from 'vitest'
import { BLOCK_OPTIONS, createBlockFromOption } from './block-picker'
import { HERO_PRESET } from '../server/render/presets'
import { validateTemplateDefinition } from '../server/templates/definition'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/

describe('BLOCK_OPTIONS', () => {
  it('lists the 7 options, each with a description', () => {
    expect(BLOCK_OPTIONS.map((o) => o.label)).toEqual([
      'Text',
      'Timeline',
      'Gallery',
      'Carousel',
      '3×3 Photo Grid',
      'Hero',
      'Custom (blank)',
    ])
    for (const o of BLOCK_OPTIONS)
      expect(o.description.length).toBeGreaterThan(0)
  })
})

describe('createBlockFromOption', () => {
  it.each(['text', 'timeline', 'gallery', 'carousel', 'photoGrid'] as const)(
    'built-in %s has its type and no markup or fields',
    (id) => {
      const b = createBlockFromOption(id, 2)
      expect(b.type).toBe(id)
      expect(b.position).toBe(2)
      expect(b.markup).toBeUndefined()
      expect(b.fields).toBeUndefined()
      expect(b.id).toMatch(UUID)
    },
  )

  it('hero returns the Hero preset as a custom Block', () => {
    const b = createBlockFromOption('hero', 0)
    expect(b.type).toBe('custom')
    expect(b.fields).toEqual(HERO_PRESET.fields)
    expect(b.fields).not.toBe(HERO_PRESET.fields)
    expect(b.markup).toContain('{{title}}')
    expect(b.markup).toContain('{{coverPhoto.url}}')
    expect(b.css).toBe(HERO_PRESET.css)
  })

  it('custom is blank with no fields and empty markup', () => {
    const b = createBlockFromOption('custom', 0)
    expect(b).toMatchObject({ type: 'custom', fields: [], markup: '' })
  })

  it('gives a fresh UUID each time', () => {
    const ids = BLOCK_OPTIONS.flatMap((o) => [
      createBlockFromOption(o.id, 0).id,
      createBlockFromOption(o.id, 0).id,
    ])
    expect(new Set(ids).size).toBe(ids.length)
    for (const id of ids) expect(id).toMatch(UUID)
  })

  it('uses the injected id generator', () => {
    expect(createBlockFromOption('text', 0, () => 'x').id).toBe('x')
  })

  it('every option produces a Block that passes the validator', () => {
    const blocks = BLOCK_OPTIONS.map((o, i) => createBlockFromOption(o.id, i))
    const r = validateTemplateDefinition({
      name: 'T',
      description: '',
      definition: {
        version: 1,
        wrapper: { classes: '', css: '', compiledCss: '', script: '' },
        blocks,
      },
    })
    expect(r.ok ? {} : r.errors).toEqual({})
  })

  it('throws on an unknown option', () => {
    expect(() => createBlockFromOption('nope' as never, 0)).toThrow()
  })
})
