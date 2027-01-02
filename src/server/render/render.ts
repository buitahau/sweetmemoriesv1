// Shared renderer (ADR 0012, ADR 0013, ADR 0015): a pure function from a Template
// definition plus field data to `{ html, css, scripts }`. No I/O, no DOM, no
// dependencies, so it runs on Workers and in the browser, for the preview and
// later for public pages. Only Block fields are ever substituted: never User data
// or `created_by`.
import type {
  TemplateBlock,
  TemplateField,
  ValidDefinition,
} from '../templates/definition'

import { PHOTO_PREFIX } from '../photo-prefix'

export { PHOTO_PREFIX }

/** Origins whose `https:` photo URLs are accepted. None in v1. */
export const PHOTO_ORIGIN_ALLOWLIST: readonly string[] = []

export const BASE_CONTAINMENT_CSS =
  '[data-sm-block] { contain: paint !important; position: relative !important; isolation: isolate !important; }'

const ANCHOR_REL = 'noopener noreferrer nofollow'

export type PhotoValue = { url: string; alt: string }
export type FieldValue = string | PhotoValue
/** Field values by Block id, then by field name. */
export type RenderData = Record<string, Record<string, FieldValue | undefined>>

export type RenderOptions = {
  /** Allowed relative photo path prefix. Defaults to `/placeholders/`. */
  photoPrefix?: string
  /** Markup for Blocks that do not carry their own (built-in types). */
  resolveMarkup?: (block: TemplateBlock) => string | undefined
  /** Fields for Blocks that do not carry their own (built-in types). */
  resolveFields?: (block: TemplateBlock) => TemplateField[] | undefined
  /** Code-owned base CSS for a Block (built-in types), added before its own CSS and scoped to it. */
  resolveCss?: (block: TemplateBlock) => string | undefined
}

export type RenderResult = { html: string; css: string; scripts: string[] }

/**
 * Prefixes every selector of code-owned base CSS (plain `sel { decls }` rules, no
 * at-rules) with `[data-sm-block="<id>"] ` so it applies to that Block only.
 */
export function scopeBaseCss(css: string, blockId: string): string {
  const prefix = `[data-sm-block="${blockId}"] `
  return css.replace(
    /(^|\})\s*([^{}]+)\{/g,
    (_m, open: string, sels: string) =>
      `${open} ${sels
        .split(',')
        .map((s) => prefix + s.trim())
        .join(', ')} {`,
  )
}

export function escapeText(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
}

export function escapeAttr(value: string): string {
  return escapeText(value).replace(/"/g, '&quot;').replace(/'/g, '&#39;')
}

function hasUnsafeChar(url: string): boolean {
  for (let i = 0; i < url.length; i++) {
    const c = url.charCodeAt(i)
    if (c <= 0x20 || c === 0x7f || c === 0x5c) return true
  }
  return false
}

/** Returns the URL when it is a safe photo URL, else "". */
export function safePhotoUrl(
  url: string,
  prefix: string = PHOTO_PREFIX,
): string {
  // Control characters and whitespace can hide a scheme from the checks below.
  if (hasUnsafeChar(url)) return ''
  if (url.startsWith(prefix)) {
    const rest = url.slice(prefix.length)
    if (rest === '' || /[?#:]/.test(rest)) return ''
    if (
      rest.split('/').some((seg) => seg === '' || seg === '.' || seg === '..')
    ) {
      return ''
    }
    if (/%2e|%2f|%5c/i.test(rest)) return ''
    return url
  }
  if (url.startsWith('https://')) {
    try {
      const origin = new URL(url).origin
      if (PHOTO_ORIGIN_ALLOWLIST.includes(origin)) return url
    } catch {
      return ''
    }
  }
  return ''
}

// Any `{{...}}` is a placeholder; ones that are not `name` or `name.url|alt` render empty.
const PLACEHOLDER = /\{\{([^{}]*)\}\}/g
const PLACEHOLDER_BODY = /^([A-Za-z][A-Za-z0-9]*)(?:\.(url|alt))?$/
const ANCHOR_OPEN = /<a(?=[\s/>])/gi

/**
 * Forces the safe `rel` on every `<a>`. It goes straight after the tag name so it
 * is the first `rel` the HTML parser sees (the first duplicate attribute wins),
 * whatever the author wrote. Author attributes are left untouched.
 */
function addAnchorRel(markup: string): string {
  return markup.replace(ANCHOR_OPEN, `<a rel="${ANCHOR_REL}"`)
}

// Escaping depends on the placeholder type, not its position. `text` and `longText`
// values use attribute-safe escaping so they cannot break out of a quoted attribute
// (this is identical to text escaping in element content). A placeholder in a URL
// attribute such as `href` is still NOT safe for untrusted data: the markup checker
// (template-code-checks task 03) must restrict positions before any caller passes
// User data.
function fillPlaceholders(
  markup: string,
  fields: TemplateField[],
  values: Record<string, FieldValue | undefined>,
  prefix: string,
): string {
  const types = new Map(fields.map((f) => [f.name, f.type]))
  // Single pass: substituted values are never re-scanned for placeholders.
  return markup.replace(PLACEHOLDER, (_m, body: string) => {
    const parsed = PLACEHOLDER_BODY.exec(body.trim())
    if (!parsed) return ''
    const name = parsed[1]
    const part = parsed[2] as 'url' | 'alt' | undefined
    const type = types.get(name)
    const value = Object.prototype.hasOwnProperty.call(values, name)
      ? values[name]
      : undefined
    if (type === 'text' && part === undefined && typeof value === 'string') {
      return escapeAttr(value)
    }
    if (
      type === 'longText' &&
      part === undefined &&
      typeof value === 'string'
    ) {
      return escapeAttr(value).replace(/\r\n|\r|\n/g, '<br>')
    }
    if (
      type === 'photo' &&
      part !== undefined &&
      typeof value === 'object' &&
      value !== null
    ) {
      if (part === 'url') {
        return typeof value.url === 'string'
          ? escapeAttr(safePhotoUrl(value.url, prefix))
          : ''
      }
      return typeof value.alt === 'string' ? escapeAttr(value.alt) : ''
    }
    return ''
  })
}

// Only ids that cannot break out of a selector string are used in script wiring.
const SAFE_ID = /^[A-Za-z0-9-]+$/

function wrapScript(script: string, element: string): string {
  return `(function (root) {\n"use strict";\n${script}\n}).call(undefined, ${element})`
}

/**
 * Renders a Template definition plus field data.
 *
 * Assumptions for callers (public page, task 02, per-iframe preview of ADR 0016):
 * each script finds its element with `document.querySelector`, so the returned
 * `html` must be in the DOM before any of `scripts` run (place scripts after the
 * HTML), and a document must hold only one rendered Template (`[data-sm-template]`
 * matches the first one).
 */
export function renderTemplate(
  definition: ValidDefinition,
  data: RenderData = {},
  options: RenderOptions = {},
): RenderResult {
  const prefix = options.photoPrefix ?? PHOTO_PREFIX
  const blocks = [...definition.blocks].sort((a, b) => a.position - b.position)

  const css: string[] = [BASE_CONTAINMENT_CSS]
  const scripts: string[] = []
  const sections: string[] = []

  const { wrapper } = definition
  if (wrapper.compiledCss.trim() !== '') css.push(wrapper.compiledCss)
  if (wrapper.script.trim() !== '') {
    scripts.push(
      wrapScript(
        wrapper.script,
        `document.querySelector('[data-sm-template]')`,
      ),
    )
  }

  for (const block of blocks) {
    const markup = block.markup ?? options.resolveMarkup?.(block) ?? ''
    const inner = fillPlaceholders(
      addAnchorRel(markup),
      block.fields ?? options.resolveFields?.(block) ?? [],
      data[block.id] ?? {},
      prefix,
    )
    sections.push(
      `<section data-sm-block="${escapeAttr(block.id)}" class="${escapeAttr(block.classes)}"><div data-sm-root>${inner}</div></section>`,
    )
    const baseCss = options.resolveCss?.(block)
    if (baseCss && baseCss.trim() !== '' && SAFE_ID.test(block.id)) {
      css.push(scopeBaseCss(baseCss, block.id))
    }
    if (block.compiledCss.trim() !== '') css.push(block.compiledCss)
    if (block.script.trim() !== '' && SAFE_ID.test(block.id)) {
      scripts.push(
        wrapScript(
          block.script,
          `document.querySelector('[data-sm-block="${block.id}"] > [data-sm-root]')`,
        ),
      )
    }
  }

  const html = `<div data-sm-template class="${escapeAttr(wrapper.classes)}">${sections.join('')}</div>`
  return { html, css: css.join('\n'), scripts }
}
