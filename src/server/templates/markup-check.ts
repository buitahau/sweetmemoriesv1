// Markup checker (ADR 0014, template-code-checks task 03). Parses Admin-authored custom
// Block markup with parse5 and rejects everything outside the enumerated tag and
// attribute allowlist, unsafe URLs, and placeholders outside the ADR 0012 positions.
// Pure: no I/O, no DOM. parse5 is plain JS, so it runs on Workers and in Vitest.
import { parseFragment } from 'parse5'
import type { DefaultTreeAdapterMap } from 'parse5'

import { PHOTO_PREFIX } from '../photo-prefix'
import { CLASSES_PATTERN, CLASSES_PATTERN_MESSAGE } from './definition'
import type { TemplateField } from './definition'

export type MarkupError = { message: string; line: number; column: number }

export type CheckMarkupResult = { ok: true } | { ok: false; errors: MarkupError[] }

export const ALLOWED_TAGS: ReadonlySet<string> = new Set([
  'div', 'span', 'p', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'section', 'article',
  'header', 'footer', 'figure', 'figcaption', 'blockquote', 'q', 'cite', 'ul', 'ol',
  'li', 'dl', 'dt', 'dd', 'strong', 'em', 'b', 'i', 'u', 's', 'small', 'mark', 'sub',
  'sup', 'br', 'hr', 'time', 'abbr', 'a', 'img',
])

const ID_PATTERN = /^[A-Za-z][A-Za-z0-9_-]{0,63}$/
const DIGITS = /^\d+$/
// `data-sm-*` is reserved for the renderer's own hooks (data-sm-block, data-sm-root).
const DATA_ARIA = /^(data|aria)-[a-z0-9_.:-]+$/
// Strict ADR 0012 grammar: exactly `{{name}}` or `{{name.url|alt}}`, no spaces, no extra braces.
const BRACE_RUN = /(\{{2,})([^{}]*)(\}*)/g
const FIELD_REF = /^([a-z][a-zA-Z0-9]*)(?:\.(url|alt))?$/

type Node = DefaultTreeAdapterMap['node']
type Element = DefaultTreeAdapterMap['element']
type Fields = ReadonlyMap<string, TemplateField>

/** Decoded URL value with the whitespace browsers ignore removed. */
function normalizeUrl(value: string): string {
  return value
    // eslint-disable-next-line no-control-regex
    .replace(/^[\u0000- ]+|[\u0000- ]+$/g, '')
    .replace(/[\t\n\r]/g, '')
}

const SCHEME = /^([a-z][a-z0-9+.-]*):/i

function checkHref(value: string): string | null {
  const v = normalizeUrl(value)
  const scheme = SCHEME.exec(v)
  if (scheme) {
    const s = scheme[1].toLowerCase()
    return s === 'https' || s === 'mailto'
      ? null
      : `URL scheme ${s}: is not allowed in href`
  }
  if (/^[/\\]{2}/.test(v) || v.startsWith('\\')) {
    return 'Protocol-relative URLs are not allowed in href'
  }
  return null
}

function checkSrc(value: string): string | null {
  const v = normalizeUrl(value)
  // Resolve like a browser (this also folds %2e%2e and .%2e into `..`) and require the
  // result to stay under the photo prefix.
  let resolved: string | null
  try {
    resolved = new URL(v, 'https://x.invalid').pathname
  } catch {
    resolved = null
  }
  const ok =
    v.startsWith(PHOTO_PREFIX) &&
    !v.includes('\\') &&
    resolved !== null &&
    resolved.startsWith(PHOTO_PREFIX)
  return ok ? null : `src accepts only a photo path under ${PHOTO_PREFIX}`
}

export function checkMarkup(
  markup: string,
  fields: readonly TemplateField[],
): CheckMarkupResult {
  const errors: MarkupError[] = []
  const byName: Fields = new Map(fields.map((f) => [f.name, f]))

  const lineStarts = [0]
  for (let i = 0; i < markup.length; i++) {
    if (markup[i] === '\n') lineStarts.push(i + 1)
  }
  const pos = (offset: number) => {
    let line = 0
    while (line + 1 < lineStarts.length && lineStarts[line + 1] <= offset) line++
    return { line: line + 1, column: offset - lineStarts[line] + 1 }
  }
  const add = (message: string, offset: number) => {
    errors.push({ message, ...pos(offset) })
  }

  // A placeholder can never be part of a tag name: `<{{x}}>` parses as text.
  for (const m of markup.matchAll(/<\/?\s*\{\{/g)) {
    add('Placeholders are not allowed in tag names', m.index)
  }

  const fragment = parseFragment(markup, {
    sourceCodeLocationInfo: true,
    // parse5 keeps only the first copy of a repeated attribute, so the checker would
    // never see the rest. Reject them rather than depend on every parser agreeing.
    onParseError: (e) => {
      if (e.code === 'duplicate-attribute') {
        // parse5 reports the offset just after the repeated attribute's name.
        const before = markup.slice(0, e.startOffset)
        const name = /[^\s=/>]+$/.exec(before)?.[0] ?? ''
        add(`Duplicate attribute ${name.toLowerCase()}`, e.startOffset - name.length)
      }
    },
  })

  /**
   * Parses every `{{...}}` run in a value. `raw` is the source text the value came from,
   * used to point each error at the placeholder itself.
   */
  function refs(value: string, offset: number, raw?: string) {
    const out: { field: TemplateField; prop?: 'url' | 'alt'; text: string; where: number }[] = []
    for (const m of value.matchAll(BRACE_RUN)) {
      const at = raw !== undefined && raw.indexOf(m[0]) >= 0 ? raw.indexOf(m[0]) : m.index
      const where = offset + at
      const ref =
        m[1].length === 2 && m[3].length === 2 ? FIELD_REF.exec(m[2]) : null
      if (!ref) {
        add(`Invalid placeholder: ${m[0]}`, where)
        continue
      }
      const field = byName.get(ref[1])
      if (!field) {
        add(`Unknown field: ${ref[1]}`, where)
        continue
      }
      out.push({ field, prop: ref[2] as 'url' | 'alt' | undefined, text: m[0], where })
    }
    return { out }
  }

  function checkText(value: string, offset: number, raw: string) {
    for (const r of refs(value, offset, raw).out) {
      const where = r.where
      if (r.field.type === 'photo') {
        if (r.prop === 'alt') continue
        add(
          r.prop === 'url'
            ? '.url is allowed only in img src'
            : `Photo field ${r.field.name} needs .alt here`,
          where,
        )
      } else if (r.prop) {
        add(`Field ${r.field.name} has no .${r.prop}`, where)
      }
    }
  }

  function checkPlaceholderAttr(
    el: Element,
    name: string,
    value: string,
    offset: number,
    raw: string,
  ) {
    const found = refs(value, offset, raw).out
    const tag = el.tagName
    if (name === 'href') {
      add('Placeholders are not allowed in href', offset)
    } else if (name === 'src' && tag === 'img') {
      const whole = found.length === 1 && value === found[0].text
      const r = found[0]
      if (!whole || r.field.type !== 'photo' || r.prop !== 'url') {
        add("src accepts only a photo field's .url", offset)
      }
    } else if (name === 'alt' && tag === 'img') {
      for (const r of found) {
        if (r.field.type !== 'photo' || r.prop !== 'alt') {
          add("alt accepts only a photo field's .alt", offset)
          break
        }
      }
    } else {
      add('Placeholders are only allowed in text, img src and img alt', offset)
    }
  }

  function checkAttribute(
    el: Element,
    name: string,
    value: string,
    offset: number,
    raw: string,
  ) {
    const tag = el.tagName
    if (name.includes('{{') || name.includes('}}')) {
      add('Placeholders are not allowed in attribute names', offset)
      return
    }
    const styleHint = name === 'style' ? '; use the Block CSS' : ''
    const allowed =
      name === 'class' ||
      name === 'id' ||
      name === 'title' ||
      name === 'role' ||
      (DATA_ARIA.test(name) && !name.startsWith('data-sm-')) ||
      (name === 'alt' && tag === 'img') ||
      (name === 'src' && tag === 'img') ||
      ((name === 'width' || name === 'height') && tag === 'img') ||
      (name === 'href' && tag === 'a') ||
      (name === 'datetime' && tag === 'time')
    if (!allowed) {
      add(`Attribute ${name} is not allowed${styleHint}`, offset)
      return
    }

    if (value.includes('{{') || value.includes('}}')) {
      const eq = raw.indexOf('=')
      if (eq === -1 || raw.slice(eq + 1).trimStart()[0] !== '"') {
        add('Placeholder attributes must be double-quoted', offset)
        return
      }
      checkPlaceholderAttr(el, name, value, offset, raw)
      return
    }

    let message: string | null = null
    switch (name) {
      case 'class':
        if (value !== '' && (value.length > 300 || !CLASSES_PATTERN.test(value))) {
          message = CLASSES_PATTERN_MESSAGE
        }
        break
      case 'id':
        if (!ID_PATTERN.test(value)) {
          message =
            'id must start with a letter and use only letters, digits, - and _ (up to 64 characters)'
        }
        break
      case 'width':
      case 'height':
        if (!DIGITS.test(value)) message = `${name} accepts digits only`
        break
      case 'href':
        message = checkHref(value)
        break
      case 'src':
        message = checkSrc(value)
        break
    }
    if (message) add(message, offset)
  }

  function walk(node: Node) {
    if ('tagName' in node) {
      const el = node
      const loc = el.sourceCodeLocation
      const elOffset = loc?.startOffset ?? 0
      if (!ALLOWED_TAGS.has(el.tagName) || el.namespaceURI !== 'http://www.w3.org/1999/xhtml') {
        add(`Tag ${el.tagName} is not allowed`, elOffset)
        return // nothing inside a rejected tag is meaningful
      }
      for (const attr of el.attrs) {
        const aLoc = loc?.attrs?.[attr.name]
        const offset = aLoc?.startOffset ?? elOffset
        const raw = aLoc ? markup.slice(aLoc.startOffset, aLoc.endOffset) : ''
        checkAttribute(el, attr.name, attr.value, offset, raw)
      }
      for (const child of el.childNodes) walk(child)
    } else if ('childNodes' in node) {
      for (const child of node.childNodes) walk(child)
    } else if (node.nodeName === '#text') {
      const loc = node.sourceCodeLocation
      const start = loc?.startOffset ?? 0
      checkText(node.value, start, loc ? markup.slice(start, loc.endOffset) : node.value)
    } else if (node.nodeName === '#comment') {
      add('Comments are not allowed', node.sourceCodeLocation?.startOffset ?? 0)
    }
  }

  walk(fragment)

  if (errors.length === 0) return { ok: true }
  errors.sort((a, b) => a.line - b.line || a.column - b.column)
  return { ok: false, errors }
}
