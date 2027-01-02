import { describe, expect, it } from 'vitest'
import type { TemplateBlock, ValidDefinition } from '../templates/definition'
import { renderTemplate, safePhotoUrl } from './render'

const uuid = (n: number) =>
  `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`

const block = (
  i: number,
  extra: Partial<TemplateBlock> = {},
): TemplateBlock => ({
  id: uuid(i + 1),
  position: i,
  type: 'custom',
  name: `Block ${i}`,
  classes: '',
  css: '',
  compiledCss: '',
  script: '',
  markup: '',
  fields: [],
  ...extra,
})

const def = (
  blocks: TemplateBlock[],
  wrapper: Partial<ValidDefinition['wrapper']> = {},
): ValidDefinition => ({
  version: 1,
  wrapper: { classes: '', css: '', compiledCss: '', script: '', ...wrapper },
  blocks,
})

const textBlock = (markup = '<p>{{title}}</p>') =>
  block(0, {
    markup,
    fields: [{ name: 'title', label: 'Title', type: 'text' }],
  })

describe('renderTemplate structure', () => {
  it('nests section and data-sm-root inside the template div, in position order', () => {
    const b0 = block(0, { markup: '<i>a</i>', classes: 'one' })
    const b1 = block(1, { markup: '<i>b</i>', classes: 'two' })
    const { html } = renderTemplate(def([b1, b0], { classes: 'page' }))
    expect(html).toBe(
      `<div data-sm-template class="page">` +
        `<section data-sm-block="${b0.id}" class="one"><div data-sm-root><i>a</i></div></section>` +
        `<section data-sm-block="${b1.id}" class="two"><div data-sm-root><i>b</i></div></section>` +
        `</div>`,
    )
  })

  it('renders an empty template', () => {
    expect(renderTemplate(def([])).html).toBe(
      '<div data-sm-template class=""></div>',
    )
  })

  it('escapes classes containing a quote', () => {
    const { html } = renderTemplate(
      def([block(0, { classes: 'a" onmouseover="x' })], { classes: 'w"><b' }),
    )
    expect(html).toContain('class="a&quot; onmouseover=&quot;x"')
    expect(html).toContain('class="w&quot;&gt;&lt;b"')
    expect(html).not.toContain('onmouseover="x"')
  })

  it('uses resolveMarkup for Blocks without their own markup', () => {
    const b = block(0, { type: 'text', markup: undefined, fields: undefined })
    const { html } = renderTemplate(
      def([b]),
      {},
      { resolveMarkup: () => '<h2>Hi</h2>' },
    )
    expect(html).toContain('<h2>Hi</h2>')
  })
})

describe('text escaping', () => {
  it('renders <b>hi</b> as text', () => {
    const b = textBlock()
    const { html } = renderTemplate(def([b]), {
      [b.id]: { title: '<b>hi</b> & co' },
    })
    expect(html).toContain('<p>&lt;b&gt;hi&lt;/b&gt; &amp; co</p>')
    expect(html).not.toContain('<b>')
  })

  it('turns longText newlines into <br> after escaping', () => {
    const b = block(0, {
      markup: '<p>{{body}}</p>',
      fields: [{ name: 'body', label: 'Body', type: 'longText' }],
    })
    const { html } = renderTemplate(def([b]), {
      [b.id]: { body: 'a<\r\nb\nc' },
    })
    expect(html).toContain('<p>a&lt;<br>b<br>c</p>')
  })

  it('does not re-scan substituted values for placeholders', () => {
    const b = block(0, {
      markup: '<p>{{a}}{{b}}</p>',
      fields: [
        { name: 'a', label: 'A', type: 'text' },
        { name: 'b', label: 'B', type: 'text' },
      ],
    })
    const { html } = renderTemplate(def([b]), {
      [b.id]: { a: '{{b}}', b: 'X' },
    })
    expect(html).toContain('<p>{{b}}X</p>')
  })

  it('renders unknown, missing and mismatched placeholders empty', () => {
    const b = block(0, {
      markup:
        '<p>[{{nope}}][{{title}}][{{title.url}}][{{__proto__}}][{{constructor}}]</p>',
      fields: [{ name: 'title', label: 'Title', type: 'text' }],
    })
    expect(renderTemplate(def([b])).html).toContain('<p>[][][][][]</p>')
    const { html } = renderTemplate(def([b]), { [b.id]: { title: 'T' } })
    expect(html).toContain('<p>[][T][][][]</p>')
  })

  it('ignores data for fields the Block does not declare', () => {
    const b = block(0, { markup: '<p>{{secret}}</p>', fields: [] })
    const { html } = renderTemplate(def([b]), { [b.id]: { secret: 'x' } })
    expect(html).toContain('<p></p>')
  })

  it('text values cannot break out of a quoted attribute', () => {
    const b = block(0, {
      markup: '<span title="{{t}}">{{l}}</span>',
      fields: [
        { name: 't', type: 'text' },
        { name: 'l', type: 'longText' },
      ],
    } as never)
    const { html } = renderTemplate(def([b]), {
      [b.id]: { t: 'x" onclick="y', l: "a'b\nc" },
    })
    expect(html).toContain('title="x&quot; onclick=&quot;y"')
    expect(html).toContain('a&#39;b<br>c')
  })
})

describe('photos', () => {
  const photoBlock = () =>
    block(0, {
      markup: '<img src="{{cover.url}}" alt="{{cover.alt}}">',
      fields: [{ name: 'cover', label: 'Cover', type: 'photo' }],
    })

  it('keeps a hostile alt inside the attribute', () => {
    const b = photoBlock()
    const { html } = renderTemplate(def([b]), {
      [b.id]: {
        cover: { url: '/placeholders/a.jpg', alt: '" onerror="alert(1)' },
      },
    })
    expect(html).toContain(
      '<img src="/placeholders/a.jpg" alt="&quot; onerror=&quot;alert(1)">',
    )
  })

  it.each([
    'javascript:alert(1)',
    'JaVaScRiPt:alert(1)',
    ' javascript:alert(1)',
    'data:image/png;base64,AAAA',
    'https://evil.example/a.jpg',
    'http://evil.example/a.jpg',
    '//evil.example/a.jpg',
    '/other/a.jpg',
    '/placeholders/../secret.jpg',
    '/placeholders/a.jpg?x=1',
    '/placeholders/%2e%2e/a.jpg',
    '/placeholders/',
    '',
  ])('gives an empty src for %j', (url) => {
    const b = photoBlock()
    const { html } = renderTemplate(def([b]), {
      [b.id]: { cover: { url, alt: 'x' } },
    })
    expect(html).toContain('<img src="" alt="x">')
  })

  it('gives an empty src for a missing photo value', () => {
    const b = photoBlock()
    expect(renderTemplate(def([b])).html).toContain('<img src="" alt="">')
  })

  it('accepts paths under a custom prefix', () => {
    expect(safePhotoUrl('/photos/u/1.jpg', '/photos/')).toBe('/photos/u/1.jpg')
    expect(safePhotoUrl('/placeholders/1.jpg', '/photos/')).toBe('')
  })
})

describe('anchors', () => {
  it('adds the forced rel first on every <a>, ahead of any author rel', () => {
    const b = block(0, {
      markup:
        '<a href="/x">1</a><a href="/y" rel="opener">2</a><A HREF=\'/z\' REL=opener>3</A><a href="/w"/>',
    })
    const { html } = renderTemplate(def([b]))
    const tags = html.match(/<a\b[^>]*>/gi) ?? []
    expect(tags).toHaveLength(4)
    for (const t of tags) {
      expect(t).toMatch(/^<a rel="noopener noreferrer nofollow"/i)
    }
  })

  it('does not touch other tags starting with a', () => {
    const b = block(0, { markup: '<abbr>x</abbr><article></article>' })
    expect(renderTemplate(def([b])).html).not.toContain('rel=')
  })

  it('forced rel comes first even when the author hides a duplicate rel', () => {
    for (const m of [
      '<a/rel=opener href=/x>',
      '<a href="/y"rel="opener">',
      '<a rel href=/z>',
    ]) {
      const html = renderTemplate(def([block(0, { markup: m })])).html
      expect(html).toContain('<a rel="noopener noreferrer nofollow"')
    }
  })

  it('adds rel when an unquoted value contains an apostrophe', () => {
    const html = renderTemplate(
      def([block(0, { markup: "<a href=/x title=it's>link</a>" })]),
    ).html
    expect(html).toContain('<a rel="noopener noreferrer nofollow" href=/x')
  })

  it('leaves attribute values containing rel= unchanged', () => {
    const html = renderTemplate(
      def([block(0, { markup: '<a href="/x" title="a rel=b">t</a>' })]),
    ).html
    expect(html).toContain('title="a rel=b">t</a>')
  })
})

describe('css', () => {
  it('starts with the base containment rule and appends compiled CSS in order', () => {
    const b0 = block(0, { compiledCss: '.b0{}' })
    const b1 = block(1, { compiledCss: '.b1{}' })
    const { css } = renderTemplate(def([b0, b1], { compiledCss: '.w{}' }))
    expect(css.startsWith('[data-sm-block] {')).toBe(true)
    expect(css).toContain('contain: paint !important')
    expect(css).toContain('position: relative !important')
    expect(css).toContain('isolation: isolate !important')
    expect(css.indexOf('.w{}')).toBeLessThan(css.indexOf('.b0{}'))
    expect(css.indexOf('.b0{}')).toBeLessThan(css.indexOf('.b1{}'))
  })
})

describe('scripts', () => {
  it('emits one strict-mode entry per script, wrapper first, bound to the right element', () => {
    const b0 = block(0, { script: 'root.dataset.a = "1"' })
    const b1 = block(1)
    const b2 = block(2, { script: 'root.dataset.c = "3"' })
    const { scripts, html } = renderTemplate(
      def([b0, b1, b2], { script: 'root.dataset.w = "0"' }),
    )
    expect(scripts).toHaveLength(3)
    expect(scripts[0]).toBe(
      `(function (root) {\n"use strict";\nroot.dataset.w = "0"\n}).call(undefined, document.querySelector('[data-sm-template]'))`,
    )
    expect(scripts[1]).toContain(
      '(function (root) {\n"use strict";\nroot.dataset.a',
    )
    expect(scripts[1]).toContain(
      `.call(undefined, document.querySelector('[data-sm-block="${b0.id}"] > [data-sm-root]'))`,
    )
    expect(scripts[2]).toContain(b2.id)
    expect(html).not.toContain('<script')
  })

  it('emits no scripts when none are set', () => {
    expect(renderTemplate(def([block(0)])).scripts).toEqual([])
  })

  it('skips a Block script whose id is not selector-safe', () => {
    const b = block(0, { id: `x"] , body [x="`, script: 'root.a=1' })
    expect(renderTemplate(def([b])).scripts).toEqual([])
  })
})

describe('privacy and environment', () => {
  it('never outputs User fields or created_by', () => {
    const b = textBlock()
    const input = {
      ...def([b]),
      created_by: 'user-1',
      createdBy: 'user-1',
    } as ValidDefinition
    const { html, css, scripts } = renderTemplate(input, {
      [b.id]: { title: 'T' },
    })
    const all = html + css + scripts.join('')
    expect(all).not.toMatch(/created_?by|user-1/i)
  })

  it('is deterministic and does not mutate its input', () => {
    const d = def([block(1, { markup: 'b' }), block(0, { markup: 'a' })])
    const snapshot = JSON.stringify(d)
    expect(renderTemplate(d)).toEqual(renderTemplate(d))
    expect(JSON.stringify(d)).toBe(snapshot)
  })

  it('uses no Node or DOM globals (Workers compatible)', async () => {
    const { readFile } = await import('node:fs/promises')
    const src = await readFile(new URL('./render.ts', import.meta.url), 'utf8')
    const imports = (src.match(/^import [\s\S]*?from '.*'$/gm) ?? []).map((i) =>
      i.replace(/\s+/g, ' '),
    )
    expect(imports).toEqual([
      "import type { TemplateBlock, TemplateField, ValidDefinition, } from '../templates/definition'",
      "import { PHOTO_PREFIX } from '../photo-prefix'",
    ])
    expect(src).not.toMatch(/\b(require|process|Buffer|window)\b/)
  })
})
