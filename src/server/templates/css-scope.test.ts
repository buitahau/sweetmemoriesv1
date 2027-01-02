import { describe, expect, it } from 'vitest'
import { scopeCss, type CssScope } from './css-scope'

const B: CssScope = { kind: 'block', id: 'b1' }
const W: CssScope = { kind: 'wrapper' }
const S = '[data-sm-block="b1"]'

function ok(css: string, scope: CssScope = B): string {
  const r = scopeCss(css, scope)
  if (!r.ok) throw new Error(`expected ok, got ${JSON.stringify(r.errors)}`)
  return r.css
}
function errs(css: string, scope: CssScope = B): string[] {
  const r = scopeCss(css, scope)
  if (r.ok) throw new Error(`expected errors, got ${r.css}`)
  return r.errors.map((e) => e.message)
}
function rejects(css: string, message: string | RegExp, scope: CssScope = B) {
  const m = errs(css, scope)
  expect(
    m.some((x) =>
      typeof message === 'string' ? x === message : message.test(x),
    ),
  ).toBe(true)
}

describe('scopeCss selectors', () => {
  it('prefixes a plain selector (US-1.1)', () => {
    expect(ok('p { color: red }')).toBe(`${S} p{color:red}`)
  })
  it('prefixes every selector in a comma list', () => {
    expect(ok('a, .b > c { color: red }')).toBe(`${S} a,${S} .b>c{color:red}`)
  })
  it('keeps :is() and :where() lists inside one prefixed selector', () => {
    expect(ok(':is(.a, .b) p { color: red }')).toBe(
      `${S} :is(.a,.b) p{color:red}`,
    )
    expect(ok(':where(h1, h2) { margin: 0 }')).toBe(
      `${S} :where(h1,h2){margin:0}`,
    )
  })
  it('maps body to the scope element (US-1.2)', () => {
    expect(ok('body { background: black }')).toBe(`${S}{background:black}`)
    expect(ok('html { color: red }')).toBe(`${S}{color:red}`)
    expect(ok(':root { color: red }')).toBe(`${S}{color:red}`)
  })
  it('maps body.dark p to scope.dark p', () => {
    expect(ok('body.dark p { color: red }')).toBe(`${S}.dark p{color:red}`)
  })
  it('allows > after a mapped root', () => {
    expect(ok(':root > p { color: red }')).toBe(`${S}>p{color:red}`)
  })
  it('maps roots to the wrapper scope', () => {
    expect(ok('body { color: red } p { color: blue }', W)).toBe(
      '[data-sm-template]{color:red}[data-sm-template] p{color:blue}',
    )
  })
  it('rejects sibling combinators after a mapped root (US-1.9)', () => {
    const m = 'Sibling combinators after :root, html or body are not allowed'
    rejects(':root ~ section { display: none }', m)
    rejects('html + * { display: none }', m)
    rejects('body ~ div { display: none }', m)
    rejects('body + * { display: none }', m)
  })
  it('rejects mapped roots inside functional pseudo-classes', () => {
    rejects(':is(:root) ~ p { color: red }', /only allowed at the start/)
    rejects(':not(body) p { color: red }', /only allowed at the start/)
    rejects('p:has(html) { color: red }', /only allowed at the start/)
    rejects(':where(:root) p { color: red }', /only allowed at the start/)
  })
  it('rejects mapped roots after the first compound', () => {
    rejects('p body { color: red }', /only allowed at the start/)
  })
  it('rejects escaped mapped-root names the same way', () => {
    rejects(
      '\\62 ody ~ p { color: red }',
      'Sibling combinators after :root, html or body are not allowed',
    )
  })
  it('rejects leading combinators', () => {
    rejects('~ p { color: red }', /cannot start with the combinator ~/)
    rejects('> p { color: red }', /cannot start with the combinator >/)
    rejects('+ p { color: red }', /cannot start with the combinator \+/)
  })
  it('rejects :host, :host(), :host-context(), :scope, ::slotted(), ::part() (US-1.11)', () => {
    rejects(':host p { color: red }', ':host is not allowed')
    rejects(':host(.a) p { color: red }', ':host is not allowed')
    rejects(
      ':host-context(.a) p { color: red }',
      ':host-context is not allowed',
    )
    rejects(':scope ~ p {}', ':scope is not allowed')
    rejects('p:is(:scope) {}', ':scope is not allowed')
    rejects('::slotted(p) {}', '::slotted() is not allowed')
    rejects('::part(x) {}', '::part() is not allowed')
  })
  it('rejects top-level & and nested rules (US-1.11)', () => {
    rejects('& p {}', '& (nesting) is not allowed')
    rejects('p { & a { color: red } }', /nesting|Nested|parse error/)
    rejects('p { a { color: red } }', /Nested|parse error/)
    rejects('p { color: red; & a { color: blue } }', /nesting|Nested/)
  })
})

describe('scopeCss parse errors', () => {
  it('rejects a } breakout (US-1.4)', () => {
    const m = errs('} body { display:none } p {')
    expect(m[0]).toMatch(/^CSS parse error/)
  })
  it('rejects unparsable rules', () => {
    expect(errs('p { color red }')[0]).toMatch(/parse error/)
  })
  it('reports line and column', () => {
    const r = scopeCss('p { color: red }\n} x {', B)
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.errors[0].line).toBe(2)
  })
  it('accepts empty CSS', () => {
    expect(ok('')).toBe('')
  })
  it('rejects an invalid Block id', () => {
    expect(() => scopeCss('p{}', { kind: 'block', id: 'a"] x' })).toThrow()
  })
})

describe('scopeCss at-rules', () => {
  it('scopes @media contents', () => {
    expect(ok('@media (min-width: 600px) { p { color: red } }')).toBe(
      `@media (min-width:600px){${S} p{color:red}}`,
    )
  })
  it('scopes @media nested in @supports', () => {
    expect(
      ok(
        '@supports (display: grid) { @media (min-width: 1px) { p { color: red } } }',
      ),
    ).toBe(
      `@supports (display:grid){@media (min-width:1px){${S} p{color:red}}}`,
    )
  })
  it('rejects every other at-rule (US-1.3, US-1.10)', () => {
    rejects(
      '@import url(https://evil.example/x.css);',
      '@import is not allowed',
    )
    rejects('@layer base { p { color: red } }', '@layer is not allowed')
    rejects(
      '@container (min-width: 1px) { p { color: red } }',
      '@container is not allowed',
    )
    rejects('@scope (.a) { p { color: red } }', '@scope is not allowed')
    rejects('@page { margin: 0 }', '@page is not allowed')
    rejects(
      '@property --x { syntax: "<color>"; inherits: false }',
      '@property is not allowed',
    )
    rejects(
      '@starting-style { p { color: red } }',
      '@starting-style is not allowed',
    )
    rejects('@font-face { font-family: x }', '@font-face is not allowed')
    rejects('@namespace url(http://x);', '@namespace is not allowed')
    rejects('@charset "utf-8";', '@charset is not allowed')
    rejects(
      '@counter-style x { system: cyclic }',
      '@counter-style is not allowed',
    )
    rejects('@frobnicate { }', '@frobnicate is not allowed')
    rejects('@IMPORT "x.css";', '@import is not allowed')
    rejects(
      '@-webkit-keyframes x { from { a: b } }',
      '@-webkit-keyframes is not allowed',
    )
  })
  it('rejects at-rules nested inside @media', () => {
    rejects(
      '@media print { @layer a { p { color: red } } }',
      '@layer is not allowed',
    )
  })
  it('renames @keyframes and rewrites animation references', () => {
    const out = ok(
      '.a { animation: spin 1s linear infinite, other 2s } @keyframes spin { from { opacity: 0 } to { opacity: 1 } } .b { animation-name: spin }',
    )
    expect(out).toContain('@keyframes spin-b1')
    expect(out).toContain('animation:spin-b1 1s linear infinite,other 2s')
    expect(out).toContain('animation-name:spin-b1')
  })
  it('matches keyframe names across escapes', () => {
    const out = ok(
      '@keyframes \\73 pin { from { opacity: 0 } } p { animation: spin 1s } q { animation: \\73 pin 1s }',
    )
    expect(out).not.toMatch(/animation:spin 1s/)
    expect(out.match(/-b1/g)?.length).toBe(3)
  })
  it('renames keyframes per scope', () => {
    expect(
      ok('@keyframes x { from { a: b } } p { animation: x 1s }', W),
    ).toContain('x-wrapper')
  })
  it('rejects @keyframes nested in @media', () => {
    rejects(
      '@media print { @keyframes x { from { opacity: 0 } } }',
      '@keyframes is only allowed at the top level',
    )
  })
})

describe('scopeCss declarations', () => {
  it('rejects external url() (US-1.5)', () => {
    rejects(
      'div { background: url(https://tracker.example/p.gif) }',
      'External URLs are not allowed',
    )
    rejects(
      'div { background: url("//x.example/p.gif") }',
      'External URLs are not allowed',
    )
    rejects(
      'div { background: u\\72l("https://x.example/a.gif") }',
      'External URLs are not allowed',
    )
    expect(
      errs('div { background: u\\72l(https://x.example/a.gif) }')[0],
    ).toMatch(/parse error/)
    rejects(
      'div { --x: url(https://x.example/a.gif) }',
      'External URLs are not allowed',
    )
  })
  it('allows data:image and placeholder urls', () => {
    expect(
      ok('div { background: url("data:image/png;base64,AAAA") }'),
    ).toContain('data:image/png;base64,AAAA')
    expect(ok('div { background: url(/placeholders/1.jpg) }')).toContain(
      '/placeholders/1.jpg',
    )
  })
  it('rejects non-image data urls and path tricks', () => {
    rejects(
      'div { background: url("data:text/html,<p>") }',
      'External URLs are not allowed',
    )
    rejects(
      'div { background: url("data:image/svg+xml,<svg/>") }',
      'External URLs are not allowed',
    )
    rejects(
      'div { background: url(/placeholders/../x.png) }',
      'External URLs are not allowed',
    )
    rejects(
      'div { background: url(/other/1.png) }',
      'External URLs are not allowed',
    )
  })
  it('rejects image-set() and -webkit-image-set()', () => {
    rejects(
      'div { background: image-set("https://x" 1x) }',
      'image-set() is not allowed',
    )
    rejects(
      'div { background: -webkit-image-set("/placeholders/1.jpg" 1x) }',
      '-webkit-image-set() is not allowed',
    )
  })
  it('rejects position: fixed in every spelling (US-1.6)', () => {
    const m = 'position: fixed is not allowed'
    rejects('div { position: fixed; inset: 0 }', m)
    rejects('div{position:fixed}', m)
    rejects('div { POSITION: FIXED !important }', m)
    rejects('div { pos\\69tion: fixed }', m)
    rejects('div { position: fixed }', m, W)
  })
  it('rejects position values that cannot be checked', () => {
    rejects('div { position: var(--p) }', /position accepts only/)
  })
  it('allows absolute, relative and sticky on inner elements (US-1.7)', () => {
    expect(
      ok(
        '.big { position: absolute; top: 0; left: 0; width: 5000px; height: 5000px }',
      ),
    ).toContain('position:absolute')
    expect(ok('.a { position: sticky }')).toContain('position:sticky')
  })
  it('rejects position on the scope root in Block CSS', () => {
    const m = 'position is not allowed on the Block root'
    rejects(':root { position: absolute }', m)
    rejects('body { position: relative }', m)
    rejects('p, html { position: relative }', m)
  })
  it('allows position on the wrapper root and on descendants', () => {
    expect(ok(':root { position: relative }', W)).toContain('position:relative')
    expect(ok('body p { position: relative }')).toContain('position:relative')
  })
  it('rejects contain and content-visibility (US-1.8)', () => {
    rejects('section { contain: none }', 'The contain property is not allowed')
    rejects('section { CONTAIN: none }', 'The contain property is not allowed')
    rejects(
      'section { content-visibility: auto }',
      'The content-visibility property is not allowed',
    )
  })
  it('rejects behavior and -moz-binding', () => {
    rejects(
      'a { behavior: url(x.htc) }',
      'The behavior property is not allowed',
    )
    rejects(
      'a { -moz-binding: url(x.xml) }',
      'The -moz-binding property is not allowed',
    )
  })
  it('rejects </style in any case, also in strings', () => {
    rejects(
      'p::after { content: "</STYLE><script>" }',
      'The text </style is not allowed in CSS',
    )
    rejects(
      '/* </style> */ p { color: red }',
      'The text </style is not allowed in CSS',
    )
  })
  it('reports errors with a position', () => {
    const r = scopeCss('p { color: red }\nq { contain: none }', B)
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.errors[0]).toMatchObject({ line: 2 })
  })
  it('collects several errors', () => {
    const m = errs('a { contain: none; position: fixed }')
    expect(m).toHaveLength(2)
  })
})

describe('review fixes', () => {
  it.each(['body.dark', ':root:hover', 'html[lang]'])(
    'rejects position on %s (scope-root compound)',
    (sel) => {
      rejects(
        `${sel} { position: absolute !important }`,
        'position is not allowed on the Block root',
      )
    },
  )
  it('allows position on a pseudo-element of the root', () => {
    ok('body::before { position: absolute }')
  })
  it('rejects the all shorthand on root and wrapper rules', () => {
    rejects('body { all: unset !important }', /all shorthand/)
    rejects('[data-sm-block] { all: revert !important }', /all shorthand/, W)
    rejects('p { ALL: initial }', /all shorthand/)
  })
  it.each([
    'image("https://e.x")',
    'element(#a)',
    'cross-fade(50%, red, blue)',
  ])('rejects %s', (v) => {
    rejects(`p { background-image: ${v} }`, /not allowed/)
  })
  it('keeps keyframe names case-sensitive', () => {
    const out = ok(
      '@keyframes Fade { from { opacity: 0 } } @keyframes fade { from { opacity: 1 } } p { animation: Fade 1s }',
    )
    expect(out).toContain('@keyframes Fade-b1')
    expect(out).toContain('@keyframes fade-b1')
    expect(out).toContain('animation:Fade-b1 1s')
  })
  it('keeps escaped keyframe names valid', () => {
    const out = ok('@keyframes \\31 a { from { opacity: 0 } }')
    expect(out).toContain('@keyframes \\31 a-b1')
  })
})

describe('scopeCss review fixes', () => {
  it('rejects a type selector combined with a mapped root', () => {
    for (const css of ['p:root {}', '*:root p {}', 'div.x:root > p {}']) {
      rejects(css, /type selector cannot be combined/)
    }
  })
  it('accepts empty declarations (double semicolons)', () => {
    expect(ok('p { color: red;; }')).toBe(`${S} p{color:red}`)
  })
  it('rejects keyframe names that are animation keywords', () => {
    rejects(
      '@keyframes ease { from { opacity: 0 } } div { animation: 1s ease }',
      /animation keyword/,
    )
  })
})
