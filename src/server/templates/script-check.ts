// Script checker (ADR 0015, template-code-checks task 02). Parses an Admin-authored
// Block or wrapper script as a standalone Program and rejects everything the ADR
// forbids. Pure: no I/O. Runs on Workers (acorn is plain JS, no eval).
//
// The script is later wrapped as `(function (root) { "use strict"; <script> })`, so it
// is parsed here in strict mode and must parse on its own (it cannot close the wrapper).
import { parse } from 'acorn'
import type { Node } from 'acorn'

export type ScriptError = { message: string; line: number; column: number }

export type CheckScriptResult = { ok: true } | { ok: false; errors: ScriptError[] }

export const MAX_SCRIPT_BYTES = 20 * 1024

// ADR 0014 allowed tag list (createElement may only create these).
const ALLOWED_TAGS = new Set([
  'div', 'span', 'p', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'section', 'article',
  'header', 'footer', 'figure', 'figcaption', 'blockquote', 'q', 'cite', 'ul', 'ol',
  'li', 'dl', 'dt', 'dd', 'strong', 'em', 'b', 'i', 'u', 's', 'small', 'mark', 'sub',
  'sup', 'br', 'hr', 'time', 'abbr', 'a', 'img',
])

const ALLOWED_GLOBALS = new Set([
  'root', 'document', 'Math', 'Date', 'JSON', 'Number', 'String', 'Boolean', 'Array',
  'Object', 'Map', 'Set', 'Promise', 'Intl', 'parseInt', 'parseFloat', 'isNaN',
  'console', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval',
  'requestAnimationFrame', 'cancelAnimationFrame', 'matchMedia', 'getComputedStyle',
  'IntersectionObserver', 'ResizeObserver', 'Event', 'CustomEvent',
  // Value literals that are not capabilities.
  'undefined', 'NaN', 'Infinity',
])

const DOCUMENT_MEMBERS = new Set([
  'createElement', 'createTextNode', 'createDocumentFragment',
])
const OBJECT_MEMBERS = new Set([
  'keys', 'values', 'entries', 'assign', 'freeze', 'fromEntries',
])

const DENIED_MEMBERS = new Set([
  // escape and navigation
  'cookie', 'location', 'ownerDocument', 'defaultView', 'getRootNode', 'parentNode',
  'parentElement', 'closest', 'offsetParent', 'assignedSlot', 'contentWindow',
  'contentDocument', 'frameElement',
  // siblings
  'nextSibling', 'previousSibling', 'nextElementSibling', 'previousElementSibling',
  // Event to Window or outside the Block
  'view', 'composedPath', 'srcElement', 'relatedTarget', 'toElement', 'fromElement',
  // ARIA element reflection resolves ids across the whole document
  'ariaLabelledByElements', 'ariaDescribedByElements', 'ariaControlsElements',
  'ariaOwnsElements', 'ariaFlowToElements', 'ariaDetailsElements',
  'ariaErrorMessageElements', 'ariaActiveDescendantElement',
  // prototype access
  'constructor', 'prototype', '__proto__',
  // HTML injection
  'innerHTML', 'outerHTML', 'insertAdjacentHTML', 'setHTML', 'setHTMLUnsafe',
  'srcdoc', 'write', 'writeln',
  // link, source and activation
  'href', 'src', 'srcset', 'action', 'formAction', 'poster', 'click',
  'host', 'hostname', 'protocol', 'port', 'pathname', 'username', 'password',
  // styles that could undo containment
  'style', 'cssText', 'setProperty', 'attributeStyleMap', 'styleSheets',
  'adoptedStyleSheets', 'sheet', 'insertRule', 'animate', 'getAnimations',
  // top layer
  'popover', 'showPopover', 'togglePopover', 'showModal',
  'requestFullscreen', 'requestPointerLock',
  // messaging
  'sendBeacon', 'postMessage', 'open', 'importScripts',
  // attribute escape hatches
  'setAttributeNS', 'setAttributeNode', 'getAttributeNode', 'getAttributeNodeNS',
  'attributes', 'setNamedItem',
  // legacy accessors that take a property name as a string
  '__lookupGetter__', '__lookupSetter__', '__defineGetter__', '__defineSetter__',
])

const ATTRIBUTE_METHODS = new Set(['setAttribute', 'toggleAttribute', 'removeAttribute'])
const CALL_CHECKED = new Set([...ATTRIBUTE_METHODS, 'createElement'])
const ALLOWED_ATTRIBUTES = new Set(['class', 'id', 'title', 'role', 'alt'])
const ALLOWED_ATTRIBUTE_PREFIX = /^(data|aria)-[a-z0-9_.:-]*$/

const PREFIX = '"use strict";\n'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type N = any

class Scope {
  names = new Set<string>()
  constructor(readonly parent: Scope | null) {}
  has(name: string): boolean {
    return this.names.has(name) || (this.parent?.has(name) ?? false)
  }
}

function patternNames(p: N, out: Set<string>): void {
  if (!p) return
  switch (p.type) {
    case 'Identifier': out.add(p.name); break
    case 'ObjectPattern':
      for (const prop of p.properties) {
        patternNames(prop.type === 'RestElement' ? prop.argument : prop.value, out)
      }
      break
    case 'ArrayPattern': for (const e of p.elements) patternNames(e, out); break
    case 'AssignmentPattern': patternNames(p.left, out); break
    case 'RestElement': patternNames(p.argument, out); break
  }
}

const isFunction = (n: N) =>
  n.type === 'FunctionDeclaration' || n.type === 'FunctionExpression' ||
  n.type === 'ArrowFunctionExpression'

function children(node: N): N[] {
  const out: N[] = []
  for (const key of Object.keys(node)) {
    if (key === 'type' || key === 'loc' || key === 'start' || key === 'end') continue
    const v = node[key]
    if (Array.isArray(v)) {
      for (const c of v) if (c && typeof c.type === 'string') out.push(c)
    } else if (v && typeof v.type === 'string') out.push(v)
  }
  return out
}

/** `var` names hoisted to the enclosing function scope (does not enter functions). */
function collectVars(node: N, out: Set<string>): void {
  if (node.type === 'VariableDeclaration' && node.kind === 'var') {
    for (const d of node.declarations) patternNames(d.id, out)
  }
  for (const c of children(node)) {
    if (isFunction(c) || c.type === 'ClassDeclaration' || c.type === 'ClassExpression') {
      continue
    }
    collectVars(c, out)
  }
}

/** Block-level declarations among a statement list. */
function collectLexical(stmts: N[], out: Set<string>): void {
  for (const s of stmts) {
    if (s.type === 'VariableDeclaration' && s.kind !== 'var') {
      for (const d of s.declarations) patternNames(d.id, out)
    } else if (
      (s.type === 'ClassDeclaration' || s.type === 'FunctionDeclaration') && s.id
    ) {
      out.add(s.id.name)
    }
  }
}

/** Static member name: `a.b` or `a['b']` / ``a[`b`]``. Null when computed at runtime. */
function memberName(m: N): string | null {
  if (!m.computed) return m.property.type === 'Identifier' ? m.property.name : null
  return literalString(m.property)
}

function literalString(n: N): string | null {
  if (!n) return null
  if (n.type === 'Literal' && typeof n.value === 'string') return n.value
  if (n.type === 'TemplateLiteral' && n.expressions.length === 0) {
    return n.quasis[0].value.cooked ?? null
  }
  return null
}

function deniedKeyMessage(name: string, what = 'a key'): string {
  return name === 'style'
    ? `style is not allowed as ${what}; use classList`
    : `${name} is not allowed as ${what}`
}

function deniedMessage(name: string): string {
  return name === 'style'
    ? 'style is not allowed; use classList'
    : `${name} is not allowed`
}

export function checkScript(src: string): CheckScriptResult {
  const errors: ScriptError[] = []
  const add = (message: string, line: number, column: number) => {
    errors.push({ message, line, column })
  }

  if (new TextEncoder().encode(src).length > MAX_SCRIPT_BYTES) {
    add('Script must be 20 KB or less', 1, 1)
    return { ok: false, errors }
  }

  // Forbidden text: it could end the <script> element or open a double-escaped state.
  for (const [text, re] of [
    ['</script', /<\/script/gi],
    ['<!--', /<!--/g],
  ] as const) {
    for (const m of src.matchAll(re)) {
      const before = src.slice(0, m.index)
      const line = before.split('\n').length
      add(
        `The text ${text} is not allowed in scripts`,
        line,
        m.index - (before.lastIndexOf('\n') + 1) + 1,
      )
    }
  }

  let program: N
  try {
    program = parse(PREFIX + src, {
      ecmaVersion: 'latest',
      sourceType: 'script',
      locations: true,
    })
  } catch (e) {
    const err = e as { message: string; loc?: { line: number; column: number } }
    add(
      `Syntax error: ${err.message.replace(/\s*\(\d+:\d+\)$/, '')}`,
      (err.loc?.line ?? 2) - 1,
      (err.loc?.column ?? 0) + 1,
    )
    return finish(errors)
  }

  const at = (node: Node) => {
    const loc = (node as N).loc.start
    return { line: loc.line - 1, column: loc.column + 1 }
  }
  const fail = (message: string, node: Node) => {
    const p = at(node)
    add(message, p.line, p.column)
  }

  // Member objects already judged by their parent MemberExpression, and callees
  // validated by their CallExpression.
  const handledIdents = new WeakSet<object>()
  const checkedCallees = new WeakSet<object>()

  const isFreeGlobal = (n: N, name: string, scope: Scope) =>
    n?.type === 'Identifier' && n.name === name && !scope.has(name)

  function checkMember(node: N, scope: Scope) {
    const name = memberName(node)
    const obj = node.object
    const isDoc = isFreeGlobal(obj, 'document', scope)
    const isObj = isFreeGlobal(obj, 'Object', scope)
    if (isDoc || isObj) handledIdents.add(obj)

    if (name === null) {
      if (isDoc || isObj) {
        fail(`${obj.name} can only be used as ${obj.name}.<allowed member>`, node)
      }
      return
    }
    if (DENIED_MEMBERS.has(name)) {
      fail(deniedMessage(name), node.property)
    } else if (isDoc && !DOCUMENT_MEMBERS.has(name)) {
      fail(`document.${name} is not allowed; use root.${name}`, node)
    } else if (isObj && !OBJECT_MEMBERS.has(name)) {
      fail(`Object.${name} is not allowed`, node)
    }
    if (CALL_CHECKED.has(name) && !checkedCallees.has(node)) {
      fail(`${name} can only be called directly`, node.property)
    }
  }

  function checkCall(node: N) {
    const callee = node.callee
    if (callee.type === 'MemberExpression') {
      const name = memberName(callee)
      if (name && CALL_CHECKED.has(name)) {
        checkedCallees.add(callee)
        const arg = literalString(node.arguments[0])
        if (name === 'createElement') {
          if (arg === null || !ALLOWED_TAGS.has(arg.toLowerCase())) {
            fail('createElement accepts only an allowed tag name as a literal', node)
          }
        } else if (arg === null) {
          fail(`${name} accepts only an allowed attribute name as a literal`, node)
        } else {
          const a = arg.toLowerCase()
          if (!ALLOWED_ATTRIBUTES.has(a) && !ALLOWED_ATTRIBUTE_PREFIX.test(a)) {
            fail(`${name}('${arg}') is not allowed`, node)
          }
        }
      }
    } else if (
      callee.type === 'Identifier' &&
      (callee.name === 'setTimeout' || callee.name === 'setInterval')
    ) {
      // Only statically visible strings are caught here; a string held in a
      // variable is stopped at runtime by the CSP (no 'unsafe-eval').
      const a = node.arguments[0]
      if (
        a &&
        ((a.type === 'Literal' && typeof a.value === 'string') ||
          a.type === 'TemplateLiteral' ||
          (a.type === 'BinaryExpression' && a.operator === '+'))
      ) {
        fail(`${callee.name} needs a function, not a string`, node)
      }
    }
  }

  /** Denied names as keys of an object pattern or object literal. */
  function deniedKeys(pattern: N) {
    for (const prop of pattern.properties) {
      if (prop.type !== 'Property') continue
      const k = prop.computed ? literalString(prop.key) : prop.key.name ?? String(prop.key.value)
      if (k && DENIED_MEMBERS.has(k)) fail(deniedKeyMessage(k), prop.key)
    }
  }

  /** Declaration pattern: identifiers bind, they are not references. */
  function walkPattern(p: N, scope: Scope) {
    if (!p) return
    switch (p.type) {
      case 'Identifier': return
      case 'ObjectPattern':
        deniedKeys(p)
        for (const prop of p.properties) {
          if (prop.type === 'RestElement') walkPattern(prop.argument, scope)
          else {
            if (prop.computed) walk(prop.key, scope)
            walkPattern(prop.value, scope)
          }
        }
        return
      case 'ArrayPattern': for (const e of p.elements) walkPattern(e, scope); return
      case 'AssignmentPattern': walkPattern(p.left, scope); walk(p.right, scope); return
      case 'RestElement': walkPattern(p.argument, scope); return
      default: walk(p, scope)
    }
  }

  function walkFunction(fn: N, scope: Scope) {
    const inner = new Scope(scope)
    if (fn.type === 'FunctionExpression' && fn.id) inner.names.add(fn.id.name)
    // Deliberate simplification: top-level `arguments` is rejected (it would only be the
    // wrapper's own [root], harmless) rather than modelling the wrapper's bindings.
    if (fn.type !== 'ArrowFunctionExpression') inner.names.add('arguments')
    for (const p of fn.params) patternNames(p, inner.names)
    if (fn.body.type === 'BlockStatement') {
      collectVars(fn.body, inner.names)
      collectLexical(fn.body.body, inner.names)
    }
    for (const p of fn.params) walkPattern(p, inner)
    if (fn.body.type === 'BlockStatement') {
      for (const s of fn.body.body) walk(s, inner)
    } else walk(fn.body, inner)
  }

  function walkClass(cls: N, scope: Scope) {
    let inner = scope
    if (cls.type === 'ClassExpression' && cls.id) {
      inner = new Scope(scope)
      inner.names.add(cls.id.name)
    }
    if (cls.superClass) walk(cls.superClass, inner)
    for (const m of cls.body.body) {
      if (m.type === 'StaticBlock') {
        const s = new Scope(inner)
        collectVars(m, s.names)
        collectLexical(m.body, s.names)
        for (const st of m.body) walk(st, s)
        continue
      }
      if (m.computed) walk(m.key, inner)
      else if (m.key && m.key.type !== 'PrivateIdentifier') {
        // Class fields become own properties that Object.assign can copy onto a node.
        const k = m.key.name ?? String(m.key.value)
        if (DENIED_MEMBERS.has(k)) fail(deniedKeyMessage(k), m.key)
      }
      if (m.computed) {
        const k = literalString(m.key)
        if (k && DENIED_MEMBERS.has(k)) fail(deniedKeyMessage(k), m.key)
      }
      if (m.value) walk(m.value, inner)
    }
  }

  function walk(node: N, scope: Scope): void {
    if (!node) return
    switch (node.type) {
      case 'ThisExpression':
        fail('this is not allowed; use root or a local variable', node)
        return
      case 'ImportExpression':
        fail('import() is not allowed', node)
        walk(node.source, scope)
        return
      case 'Identifier': {
        if (handledIdents.has(node) || scope.has(node.name)) return
        if (!ALLOWED_GLOBALS.has(node.name)) {
          fail(`${node.name} is not allowed`, node)
        } else if (node.name === 'document' || node.name === 'Object') {
          fail(`${node.name} can only be used as ${node.name}.<allowed member>`, node)
        }
        return
      }
      case 'MemberExpression':
        checkMember(node, scope)
        walk(node.object, scope)
        if (node.computed) walk(node.property, scope)
        return
      case 'CallExpression':
        checkCall(node)
        walk(node.callee, scope)
        for (const a of node.arguments) walk(a, scope)
        return
      case 'Property':
        if (node.computed) walk(node.key, scope)
        walk(node.value, scope)
        return
      case 'ArrayExpression': {
        // `[['href', v]]` feeds Object.fromEntries / Map: an entry pair's first element is a key.
        // Only pairs nested in an array are checked; a plain `['open', 'closed']` is fine.
        for (const entry of node.elements) {
          if (entry?.type !== 'ArrayExpression') continue
          const first = entry.elements[0]
          const k = first ? literalString(first) : null
          if (k && DENIED_MEMBERS.has(k)) fail(deniedKeyMessage(k, 'an entry key'), first)
        }
        for (const e of node.elements) walk(e, scope)
        return
      }
      case 'ObjectPattern':
      case 'ObjectExpression':
        deniedKeys(node)
        for (const prop of node.properties) walk(prop, scope)
        return
      case 'LabeledStatement': walk(node.body, scope); return
      case 'BreakStatement':
      case 'ContinueStatement':
      case 'MetaProperty':
        return
      case 'VariableDeclaration':
        for (const d of node.declarations) {
          walkPattern(d.id, scope)
          walk(d.init, scope)
        }
        return
      case 'FunctionDeclaration':
      case 'FunctionExpression':
      case 'ArrowFunctionExpression':
        walkFunction(node, scope)
        return
      case 'ClassDeclaration':
      case 'ClassExpression':
        walkClass(node, scope)
        return
      case 'BlockStatement': {
        const s = new Scope(scope)
        collectLexical(node.body, s.names)
        for (const st of node.body) walk(st, s)
        return
      }
      case 'ForStatement':
      case 'ForInStatement':
      case 'ForOfStatement': {
        const s = new Scope(scope)
        const head = node.type === 'ForStatement' ? node.init : node.left
        if (head?.type === 'VariableDeclaration' && head.kind !== 'var') {
          for (const d of head.declarations) patternNames(d.id, s.names)
        }
        for (const c of children(node)) walk(c, s)
        return
      }
      case 'SwitchStatement': {
        walk(node.discriminant, scope)
        const s = new Scope(scope)
        for (const c of node.cases) collectLexical(c.consequent, s.names)
        for (const c of node.cases) {
          walk(c.test, s)
          for (const st of c.consequent) walk(st, s)
        }
        return
      }
      case 'CatchClause': {
        const s = new Scope(scope)
        patternNames(node.param, s.names)
        walkPattern(node.param, s)
        walk(node.body, s)
        return
      }
      default:
        for (const c of children(node)) walk(c, scope)
    }
  }

  const top = new Scope(null)
  collectVars(program, top.names)
  collectLexical(program.body, top.names)
  for (const s of program.body) walk(s, top)

  return finish(errors)
}

function finish(errors: ScriptError[]): CheckScriptResult {
  if (errors.length === 0) return { ok: true }
  const seen = new Set<string>()
  const unique = errors.filter((e) => {
    const k = `${e.line}:${e.column}:${e.message}`
    if (seen.has(k)) return false
    seen.add(k)
    return true
  })
  unique.sort((a, b) => a.line - b.line || a.column - b.column)
  return { ok: false, errors: unique }
}
