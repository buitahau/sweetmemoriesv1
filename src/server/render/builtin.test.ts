import { describe, expect, it } from 'vitest'
import type {
  BlockType,
  TemplateBlock,
  ValidDefinition,
} from '../templates/definition'
import {
  BUILT_IN_BLOCKS,
  isBuiltInType,
  resolveBuiltInCss,
  resolveBuiltInFields,
  resolveBuiltInMarkup,
  type BuiltInBlockType,
} from './builtin'
import { renderTemplate, type FieldValue } from './render'

const ALLOWED_TAGS = new Set(
  'div span p h1 h2 h3 h4 h5 h6 section article header footer figure figcaption blockquote q cite ul ol li dl dt dd strong em b i u s small mark sub sup br hr time abbr a img'.split(
    ' ',
  ),
)
const ALLOWED_ATTRS = new Set(['class', 'src', 'alt'])

const blockOf = (type: BlockType): TemplateBlock => ({
  id: `00000000-0000-4000-8000-00000000000${type.length}`,
  position: 0,
  type,
  name: type,
  classes: '',
  css: '',
  compiledCss: '',
  script: '',
})

const render = (type: BuiltInBlockType) => {
  const b = blockOf(type)
  const data: Record<string, FieldValue> = {}
  for (const f of BUILT_IN_BLOCKS[type].fields) {
    data[f.name] =
      f.type === 'photo'
        ? { url: `/placeholders/${f.name}.jpg`, alt: `Alt ${f.name}` }
        : `Text ${f.name}`
  }
  const def: ValidDefinition = {
    version: 1,
    wrapper: { classes: '', css: '', compiledCss: '', script: '' },
    blocks: [b],
  }
  return renderTemplate(
    def,
    { [b.id]: data },
    {
      resolveMarkup: resolveBuiltInMarkup,
      resolveFields: resolveBuiltInFields,
      resolveCss: resolveBuiltInCss,
    },
  )
}

const types = Object.keys(BUILT_IN_BLOCKS) as BuiltInBlockType[]

describe('built-in markup', () => {
  it.each(types)(
    '%s uses only ADR 0014 tags and attributes, no script',
    (t) => {
      const { markup } = BUILT_IN_BLOCKS[t]
      for (const m of markup.matchAll(/<\/?([a-z0-9]+)([^>]*)>/gi)) {
        expect(ALLOWED_TAGS.has(m[1].toLowerCase())).toBe(true)
        for (const a of m[2].matchAll(/\s([a-z-]+)=/gi)) {
          expect(ALLOWED_ATTRS.has(a[1])).toBe(true)
        }
      }
      expect(markup).not.toMatch(/<script|\son[a-z]+=|style=|javascript:/i)
    },
  )

  it.each(types)(
    '%s placeholders all reference a declared field of the right type',
    (t) => {
      const { markup, fields } = BUILT_IN_BLOCKS[t]
      const byName = new Map(fields.map((f) => [f.name, f.type]))
      expect(byName.size).toBe(fields.length)
      for (const m of markup.matchAll(/\{\{([^}]*)\}\}/g)) {
        const [name, part] = m[1].split('.')
        expect(byName.has(name)).toBe(true)
        expect(byName.get(name) === 'photo').toBe(part !== undefined)
      }
    },
  )

  it('Gallery renders 6 images with non-empty alt', () => {
    const { html } = render('gallery')
    const imgs = [...html.matchAll(/<img [^>]*>/g)].map((m) => m[0])
    expect(imgs).toHaveLength(6)
    for (const i of imgs) {
      expect(i).toMatch(/alt="[^"]+"/)
      expect(i).toMatch(/src="\/placeholders\/[^"]+"/)
    }
  })

  it('Photo Grid renders exactly 9 images', () => {
    expect(render('photoGrid').html.match(/<img /g)).toHaveLength(9)
  })

  it('Carousel has no script and scrolls with scroll-snap CSS', () => {
    const r = render('carousel')
    expect(r.scripts).toEqual([])
    expect(r.html).not.toMatch(/<script/i)
    expect(r.css).toContain('scroll-snap-type: x mandatory')
    expect(r.css).toContain('overflow-x: auto')
    expect(r.html.match(/<img /g)).toHaveLength(4)
  })

  it('Text and Timeline render their values as text', () => {
    expect(render('text').html).toContain('<h2>Text heading</h2>')
    const tl = render('timeline').html
    expect(tl).toContain('<ol class="sm-timeline">')
    expect(tl.match(/<li /g)).toHaveLength(3)
  })

  it('built-in CSS is class-scoped and free of at-imports and urls', () => {
    for (const t of types) {
      const { css } = BUILT_IN_BLOCKS[t]
      expect(css).not.toMatch(/@import|url\(|expression|<\/style/i)
      for (const rule of css.matchAll(/(?:^|\})\s*([^{}]+)\{/g)) {
        for (const sel of rule[1].split(',')) {
          expect(sel.trim()).toMatch(/^\.sm-/)
        }
      }
    }
  })

  it('prefixes every emitted base selector with the Block scope', () => {
    for (const t of types) {
      if (!BUILT_IN_BLOCKS[t].css) continue
      const b = blockOf(t)
      const { css } = render(t)
      const scope = `[data-sm-block="${b.id}"] `
      const rules = css.split('\n').slice(1).join(' ')
      for (const rule of rules.matchAll(/(?:^|\})\s*([^{}]+)\{/g)) {
        for (const sel of rule[1].split(',')) {
          expect(sel.trim().startsWith(scope + '.sm-')).toBe(true)
        }
      }
    }
  })

  it('does not style a custom Block that uses sm-* classes', () => {
    const custom: TemplateBlock = {
      ...blockOf('custom'),
      markup: '<ul class="sm-carousel"><li>x</li></ul>',
      fields: [],
    }
    const def: ValidDefinition = {
      version: 1,
      wrapper: { classes: '', css: '', compiledCss: '', script: '' },
      blocks: [custom],
    }
    const r = renderTemplate(def, {}, { resolveCss: resolveBuiltInCss })
    expect(r.css).not.toContain('sm-carousel')
  })

  it('emits base CSS after wrapper CSS and before the Block own CSS', () => {
    const b = { ...blockOf('gallery'), compiledCss: '/*own*/' }
    const def: ValidDefinition = {
      version: 1,
      wrapper: { classes: '', css: '', compiledCss: '/*wrap*/', script: '' },
      blocks: [b],
    }
    const { css } = renderTemplate(
      def,
      {},
      { resolveMarkup: resolveBuiltInMarkup, resolveCss: resolveBuiltInCss },
    )
    const w = css.indexOf('/*wrap*/')
    const base = css.indexOf('.sm-gallery')
    const own = css.indexOf('/*own*/')
    expect(w).toBeGreaterThan(-1)
    expect(base).toBeGreaterThan(w)
    expect(own).toBeGreaterThan(base)
  })

  it('resolvers return nothing for custom Blocks', () => {
    const c = blockOf('custom')
    expect(isBuiltInType('custom')).toBe(false)
    expect(resolveBuiltInMarkup(c)).toBeUndefined()
    expect(resolveBuiltInFields(c)).toBeUndefined()
    expect(resolveBuiltInCss(c)).toBeUndefined()
  })

  it('drops a photo URL with a disallowed scheme', () => {
    const b = blockOf('gallery')
    const def: ValidDefinition = {
      version: 1,
      wrapper: { classes: '', css: '', compiledCss: '', script: '' },
      blocks: [b],
    }
    const { html } = renderTemplate(
      def,
      { [b.id]: { photo1: { url: 'javascript:alert(1)', alt: 'x' } } },
      {
        resolveMarkup: resolveBuiltInMarkup,
        resolveFields: resolveBuiltInFields,
      },
    )
    expect(html).toContain('<img class="sm-gallery-img" src="" alt="x">')
    expect(html).not.toContain('javascript')
  })
})
