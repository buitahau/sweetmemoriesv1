// CSS scoper with containment (ADR 0013, template-code-checks task 01). Parses Admin
// CSS, rejects everything that could escape its Block (or the wrapper) and returns
// the same CSS with every selector prefixed by the scope element. Pure: no I/O.
//
// Workers: css-tree is plain JS (no eval), but its ESM entry calls createRequire() at
// load time (lib/data.js, lib/data-patch.js, lib/version.js), which throws on the Nitro
// cloudflare-module build. vite.config.ts aliases 'css-tree' to its prebuilt
// dist/csstree.esm bundle; verified with wrangler dev (task 01).
import * as csstree from 'css-tree'
import type { CssNode } from 'css-tree'
import { PHOTO_PREFIX } from '../photo-prefix'

export type CssScope = { kind: 'block'; id: string } | { kind: 'wrapper' }

export type CssError = { message: string; line: number; column: number }

export type ScopeCssResult =
  { ok: true; css: string } | { ok: false; errors: CssError[] }

const ID_RE = /^[A-Za-z0-9_-]+$/
const DATA_IMAGE_RE = /^data:image\/(png|jpeg|gif|webp)[;,]/i
const ALLOWED_POSITIONS = new Set(['static', 'relative', 'absolute', 'sticky'])
const DENIED_PROPERTIES = new Map<string, string>([
  ['contain', 'The contain property is not allowed'],
  ['content-visibility', 'The content-visibility property is not allowed'],
  ['all', 'The all shorthand is not allowed (it would reset containment)'],
  ['behavior', 'The behavior property is not allowed'],
  ['-moz-binding', 'The -moz-binding property is not allowed'],
])
const DENIED_FUNCTIONS = new Set([
  'image-set',
  '-webkit-image-set',
  'src',
  'image',
  'element',
  '-moz-element',
  'cross-fade',
  '-webkit-cross-fade',
])
const DENIED_PSEUDO_CLASSES = new Set(['host', 'host-context', 'scope'])
const DENIED_PSEUDO_ELEMENTS = new Set(['slotted', 'part'])
// Identifiers with a meaning inside `animation`; a keyframe name equal to one would be
// renamed in keyword position, so such names are rejected.
const ANIMATION_KEYWORDS = new Set([
  'none', 'ease', 'ease-in', 'ease-out', 'ease-in-out', 'linear', 'step-start',
  'step-end', 'infinite', 'normal', 'reverse', 'alternate', 'alternate-reverse',
  'forwards', 'backwards', 'both', 'running', 'paused', 'initial', 'inherit',
  'unset', 'revert', 'revert-layer',
])
const ROOT_TYPES = new Set(['html', 'body'])

/** Decodes CSS escapes (`\62 ody` -> `body`). */
function decode(name: string): string {
  return name
    .replace(/\\([0-9a-fA-F]{1,6})[ \t\n\r\f]?|\\([^\n])/g, (_m, hex, ch) =>
      hex
        ? String.fromCodePoint(Math.min(parseInt(hex, 16), 0x10ffff) || 0xfffd)
        : ch,
    )
}

function norm(name: string): string {
  return decode(name).toLowerCase()
}

export function scopeCss(css: string, scope: CssScope): ScopeCssResult {
  if (scope.kind === 'block' && !ID_RE.test(scope.id)) {
    throw new Error(`Invalid Block id: ${scope.id}`)
  }
  const scopeSel =
    scope.kind === 'block'
      ? `[data-sm-block="${scope.id}"]`
      : '[data-sm-template]'
  const errors: CssError[] = []
  const fail = (message: string, node?: CssNode | null) => {
    const start = node?.loc?.start
    errors.push({ message, line: start?.line ?? 1, column: start?.column ?? 1 })
  }

  if (/<\/style/i.test(css)) {
    const i = css.search(/<\/style/i)
    const before = css.slice(0, i)
    errors.push({
      message: 'The text </style is not allowed in CSS',
      line: before.split('\n').length,
      column: i - before.lastIndexOf('\n'),
    })
    return { ok: false, errors }
  }

  let ast: CssNode
  try {
    ast = csstree.parse(css, {
      positions: true,
      parseCustomProperty: true,
      onParseError: (e) => {
        const err = e as { message: string; line: number; column: number }
        errors.push({
          message: `CSS parse error: ${err.message}`,
          line: err.line,
          column: err.column,
        })
      },
    })
  } catch (e) {
    return {
      ok: false,
      errors: [
        {
          message: `CSS parse error: ${(e as Error).message}`,
          line: 1,
          column: 1,
        },
      ],
    }
  }
  if (errors.length > 0) return { ok: false, errors }

  // Keyframe names defined at top level, renamed per scope.
  const suffix = scope.kind === 'block' ? scope.id : 'wrapper'
  const keyframeNames = new Set<string>()
  for (const n of (ast as csstree.StyleSheet).children) {
    if (n.type === 'Atrule' && norm(n.name) === 'keyframes' && n.prelude) {
      const id =
        n.prelude.type === 'AtrulePrelude' ? n.prelude.children.first : null
      if (id && (id.type === 'Identifier' || id.type === 'String')) {
        keyframeNames.add(decode(id.type === 'Identifier' ? id.name : id.value))
      }
    }
  }
  // Names are compared decoded (`\61` equals `a`), case-sensitively as CSS does. A Block can
  // still write another scope's renamed name on purpose (`animation: spin-b2`); that only
  // selects keyframes that already exist on the same page, so containment is unaffected.
  const renamed = (name: string) => `${name}-${suffix}`

  function checkValue(decl: csstree.Declaration, prop: string) {
    const isAnimation = prop === 'animation' || prop === 'animation-name'
    csstree.walk(decl.value, (node: CssNode) => {
      if (node.type === 'Raw') {
        if (/url\s*\(|image-set|src\s*\(/i.test(node.value)) {
          fail('External URLs are not allowed', decl)
        } else if (prop.startsWith('--')) {
          // unparsed custom property value: nothing executable, keep as is
        } else {
          fail('CSS parse error: unparsable value', decl)
        }
      } else if (node.type === 'Url') {
        const v = node.value
        const ok =
          DATA_IMAGE_RE.test(v) ||
          (v.startsWith(PHOTO_PREFIX) && !/[\\%]|\.\.|\/\//.test(v.slice(1)))
        if (!ok) fail('External URLs are not allowed', decl)
      } else if (node.type === 'Function') {
        const fn = norm(node.name)
        if (fn === 'url') fail('External URLs are not allowed', decl)
        else if (DENIED_FUNCTIONS.has(fn)) fail(`${fn}() is not allowed`, decl)
      } else if (isAnimation && node.type === 'Identifier') {
        if (keyframeNames.has(decode(node.name))) node.name = renamed(node.name)
      } else if (
        isAnimation &&
        node.type === 'String' &&
        keyframeNames.has(decode(node.value))
      ) {
        node.value = renamed(node.value)
      }
    })
  }

  function checkDeclaration(decl: csstree.Declaration, selfScoped: boolean) {
    const prop = norm(decl.property)
    const denied = DENIED_PROPERTIES.get(prop)
    if (denied) fail(denied, decl)
    if (prop === 'position') {
      const v = decl.value
      const first = v.type === 'Value' ? v.children.first : null
      const single = v.type === 'Value' && v.children.size === 1
      const word =
        single && first?.type === 'Identifier' ? norm(first.name) : null
      if (word === 'fixed') fail('position: fixed is not allowed', decl)
      else if (!word || !ALLOWED_POSITIONS.has(word)) {
        fail('position accepts only static, relative, absolute or sticky', decl)
      } else if (selfScoped && scope.kind === 'block') {
        fail('position is not allowed on the Block root', decl)
      }
    }
    checkValue(decl, prop)
  }

  /** Validates and rewrites one Selector. Returns true when it targets the scope element alone. */
  function scopeSelector(sel: csstree.Selector): boolean {
    const nodes = sel.children.toArray()
    if (nodes[0]?.type === 'Combinator') {
      fail(
        `A selector cannot start with the combinator ${nodes[0].name.trim() || ' '}`,
        sel,
      )
      return false
    }
    // Deny-listed parts anywhere, including inside functional pseudo-classes.
    let ok = true
    csstree.walk(sel, (n: CssNode) => {
      if (n.type === 'NestingSelector') {
        fail('& (nesting) is not allowed', n)
        ok = false
      } else if (
        n.type === 'PseudoClassSelector' &&
        DENIED_PSEUDO_CLASSES.has(norm(n.name))
      ) {
        fail(`:${norm(n.name)} is not allowed`, n)
        ok = false
      } else if (
        n.type === 'PseudoElementSelector' &&
        DENIED_PSEUDO_ELEMENTS.has(norm(n.name))
      ) {
        fail(`::${norm(n.name)}() is not allowed`, n)
        ok = false
      }
    })
    if (!ok) return false

    const isRoot = (n: CssNode) =>
      (n.type === 'TypeSelector' && ROOT_TYPES.has(norm(n.name))) ||
      (n.type === 'PseudoClassSelector' && norm(n.name) === 'root')

    // Split the top-level nodes into compounds separated by combinators.
    const compounds: CssNode[][] = [[]]
    const combinators: csstree.Combinator[] = []
    for (const n of nodes) {
      if (n.type === 'Combinator') {
        combinators.push(n)
        compounds.push([])
      } else compounds[compounds.length - 1].push(n)
    }
    // Mapped roots are legal only at the top level of the first compound.
    const topLevel = new Set<CssNode>(compounds[0].filter(isRoot))
    csstree.walk(sel, (n: CssNode) => {
      if (isRoot(n) && !topLevel.has(n)) {
        fail(
          `:root, html and body are only allowed at the start of a selector, not inside :is(), :where(), :not(), :has() or after a combinator`,
          n,
        )
        ok = false
      }
    })
    if (!ok) return false

    const mapped = topLevel.size > 0
    if (mapped && combinators.length > 0) {
      const c = combinators[0].name.trim()
      if (c === '~' || c === '+') {
        fail(
          'Sibling combinators after :root, html or body are not allowed',
          combinators[0],
        )
        return false
      }
    }
    if (!mapped) {
      sel.children.prependData(
        csstree.fromPlainObject({
          type: 'Raw',
          value: `${scopeSel} `,
        }) as CssNode,
      )
      return false
    }
    // Replace the mapped root by the scope element.
    const first = compounds[0]
    if (first.some((n) => !topLevel.has(n) && n.type === 'TypeSelector')) {
      fail(
        'A type selector cannot be combined with :root, html or body in one compound',
        sel,
      )
      return false
    }
    const out: CssNode[] = [{ type: 'Raw', value: scopeSel } as CssNode]
    for (const n of first) if (!topLevel.has(n)) out.push(n)
    const rest = nodes.slice(first.length)
    sel.children.fromArray([...out, ...rest])
    // Any compound that starts with a mapped root and has no combinator after it
    // (`body.dark`, `:root:hover`, `html[lang]`) still targets the scope element.
    // A pseudo-element (`body::before`) targets a generated box, not the root.
    return (
      combinators.length === 0 &&
      !first.some((n) => n.type === 'PseudoElementSelector')
    )
  }

  function scopeRule(rule: csstree.Rule, inKeyframes = false) {
    if (inKeyframes) {
      checkBlock(rule.block, false)
      return
    }
    if (rule.prelude.type !== 'SelectorList') {
      fail('CSS parse error: invalid selector', rule)
      return
    }
    let selfScoped = false
    for (const s of rule.prelude.children.toArray()) {
      if (s.type !== 'Selector') continue
      if (scopeSelector(s)) selfScoped = true
    }
    checkBlock(rule.block, selfScoped)
  }

  function checkBlock(block: csstree.Block, selfScoped: boolean) {
    const strays: CssNode[] = []
    for (const n of block.children.toArray()) {
      if (n.type === 'Declaration') checkDeclaration(n, selfScoped)
      else if (n.type === 'Raw' && n.value.trim() === ';') {
        // stray semicolon (`color: red;;`): drop it
        strays.push(n)
      }
      else if (n.type === 'Rule') fail('Nested rules are not allowed', n)
      else if (n.type === 'Atrule')
        fail(`@${norm(n.name)} is not allowed inside a rule`, n)
      else fail('CSS parse error: unexpected content in rule', n)
    }
    if (strays.length > 0) {
      block.children.fromArray(
        block.children.toArray().filter((n) => !strays.includes(n)),
      )
    }
  }

  function scopeList(list: csstree.List<CssNode>, top: boolean) {
    for (const n of list.toArray()) {
      if (n.type === 'Rule') scopeRule(n)
      else if (n.type === 'Atrule') scopeAtrule(n, top)
      else fail('CSS parse error: unexpected content', n)
    }
  }

  function scopeAtrule(at: csstree.Atrule, top: boolean) {
    const name = norm(at.name)
    if (name === 'media' || name === 'supports') {
      if (!at.block) {
        fail(`CSS parse error: @${name} needs a block`, at)
        return
      }
      scopeList(at.block.children, false)
    } else if (name === 'keyframes') {
      if (!top) {
        fail('@keyframes is only allowed at the top level', at)
        return
      }
      const id =
        at.prelude?.type === 'AtrulePrelude' ? at.prelude.children.first : null
      if (
        !at.block ||
        !id ||
        (id.type !== 'Identifier' && id.type !== 'String')
      ) {
        fail('CSS parse error: invalid @keyframes', at)
        return
      }
      const kf = id.type === 'Identifier' ? id.name : id.value
      if (id.type === 'Identifier' && ANIMATION_KEYWORDS.has(norm(kf))) {
        fail(`@keyframes name "${kf}" is an animation keyword`, at)
        return
      }
      if (id.type === 'Identifier') id.name = renamed(id.name)
      else id.value = renamed(id.value)
      for (const r of at.block.children.toArray()) {
        if (r.type === 'Rule') scopeRule(r, true)
        else fail('CSS parse error: unexpected content in @keyframes', r)
      }
    } else {
      fail(`@${name} is not allowed`, at)
    }
  }

  scopeList((ast as csstree.StyleSheet).children, true)
  if (errors.length > 0) return { ok: false, errors }

  const out = csstree.generate(ast)
  if (/<\/style/i.test(out)) {
    return {
      ok: false,
      errors: [
        {
          message: 'The text </style is not allowed in CSS',
          line: 1,
          column: 1,
        },
      ],
    }
  }
  return { ok: true, css: out }
}
