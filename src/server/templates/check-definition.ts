// Runs every code check over a validated Template definition (template-code-checks
// task 04). Pure: no I/O. The server owns `compiledCss` (ADR 0011): it is recomputed
// here from `css` and never taken from the client. Errors are keyed by field path
// (`blocks.2.script`, `wrapper.css`), one list of messages per path.
import type { TemplateBlock, ValidDefinition } from './definition'
import { scopeCss } from './css-scope'
import { checkScript } from './script-check'
import { checkMarkup } from './markup-check'

/** Errors by field path; a path is present only when it has at least one error. */
export type CheckResult = Record<string, string[]>

export type CheckDefinitionResult = {
  /** The definition with `compiledCss` filled in ('' where the CSS failed or is empty). */
  definition: ValidDefinition
  /** Empty when everything passes. Submit requires this to be empty. */
  checkResult: CheckResult
}

type Located = { message: string; line: number; column: number }

const format = (e: Located) =>
  `${e.message} (line ${e.line}, column ${e.column})`

function record(result: CheckResult, path: string, errors: Located[]) {
  if (errors.length > 0) result[path] = errors.map(format)
}

function compile(
  css: string,
  scope: Parameters<typeof scopeCss>[1],
  path: string,
  result: CheckResult,
): string {
  if (css.trim() === '') return ''
  const r = scopeCss(css, scope)
  if (r.ok) return r.css
  record(result, path, r.errors)
  return ''
}

function checkScriptField(script: string, path: string, result: CheckResult) {
  if (script.trim() === '') return
  const r = checkScript(script)
  if (!r.ok) record(result, path, r.errors)
}

/**
 * Scopes all CSS and checks all scripts and custom Block markup. Never throws for bad
 * Admin input; a Block whose CSS fails gets an empty `compiledCss`.
 */
export function checkDefinition(
  definition: ValidDefinition,
): CheckDefinitionResult {
  const checkResult: CheckResult = {}

  const wrapper = {
    ...definition.wrapper,
    compiledCss: compile(
      definition.wrapper.css,
      { kind: 'wrapper' },
      'wrapper.css',
      checkResult,
    ),
  }
  checkScriptField(wrapper.script, 'wrapper.script', checkResult)

  const blocks: TemplateBlock[] = definition.blocks.map((block, i) => {
    const p = `blocks.${i}`
    const compiledCss = compile(
      block.css,
      { kind: 'block', id: block.id },
      `${p}.css`,
      checkResult,
    )
    checkScriptField(block.script, `${p}.script`, checkResult)
    if (block.type === 'custom') {
      const m = checkMarkup(block.markup ?? '', block.fields ?? [])
      if (!m.ok) record(checkResult, `${p}.markup`, m.errors)
    }
    return { ...block, compiledCss }
  })

  return { definition: { ...definition, wrapper, blocks }, checkResult }
}
