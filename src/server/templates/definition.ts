// Pure validator for a Template's name, description and `definition` (ADR 0011,
// ADR 0012). No I/O, no dependencies: runs on Workers and in the browser. Errors
// are keyed by field path, e.g. `name`, `wrapper.classes`, `blocks.2.fields.0.name`.

export const NAME_MAX = 80
export const DESCRIPTION_MAX = 500
export const BLOCK_NAME_MAX = 60
export const FIELD_LABEL_MAX = 60
export const CLASSES_MAX = 300
export const MAX_BLOCKS = 20
export const CSS_MAX_BYTES = 20 * 1024
export const SCRIPT_MAX_BYTES = 20 * 1024
export const MARKUP_MAX_BYTES = 50 * 1024

export const BLOCK_TYPES = [
  'text',
  'timeline',
  'gallery',
  'carousel',
  'photoGrid',
  'custom',
] as const
export type BlockType = (typeof BLOCK_TYPES)[number]

export const FIELD_TYPES = ['text', 'longText', 'photo'] as const
export type FieldType = (typeof FIELD_TYPES)[number]

export type TemplateField = { name: string; label: string; type: FieldType }

export type TemplateBlock = {
  id: string
  position: number
  type: BlockType
  name: string
  classes: string
  css: string
  compiledCss: string
  script: string
  markup?: string
  fields?: TemplateField[]
}

export type ValidDefinition = {
  version: 1
  wrapper: { classes: string; css: string; compiledCss: string; script: string }
  blocks: TemplateBlock[]
}

export type TemplateInput = {
  name: string
  description: string
  definition: ValidDefinition
}

/** Errors by field path; one message per path. */
export type ValidationErrors = Record<string, string>

export type ValidationResult =
  { ok: true; value: TemplateInput } | { ok: false; errors: ValidationErrors }

const CLASS_TOKEN = '[A-Za-z0-9_:/\\-\\[\\]\\.#%]+'
export const CLASSES_PATTERN = new RegExp(`^${CLASS_TOKEN}( ${CLASS_TOKEN})*$`)
export const FIELD_NAME_PATTERN = /^[a-z][a-zA-Z0-9]{0,39}$/
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export const CLASSES_PATTERN_MESSAGE =
  'Classes may contain only letters, digits and - _ : / [ ] . # %'

const encoder = new TextEncoder()
const byteLength = (s: string) => encoder.encode(s).length

type Obj = Record<string, unknown>
const isObj = (v: unknown): v is Obj =>
  typeof v === 'object' && v !== null && !Array.isArray(v)

/** Reads a string prop; records an error and returns '' when it is not a string. */
function str(o: Obj, key: string, path: string, errors: ValidationErrors) {
  const v = o[key]
  if (v === undefined || v === null) return ''
  if (typeof v !== 'string') {
    errors[path] = 'Must be text'
    return ''
  }
  return v
}

function checkClasses(value: string, path: string, errors: ValidationErrors) {
  if (value === '') return
  if (value.length > CLASSES_MAX) {
    errors[path] = `Classes must be ${CLASSES_MAX} characters or fewer`
  } else if (!CLASSES_PATTERN.test(value)) {
    errors[path] = CLASSES_PATTERN_MESSAGE
  }
}

function checkBytes(
  value: string,
  max: number,
  label: string,
  path: string,
  errors: ValidationErrors,
) {
  if (byteLength(value) > max) {
    errors[path] = `${label} must be ${max / 1024} KB or less`
  }
}

function checkCode(
  o: Obj,
  prefix: string,
  errors: ValidationErrors,
): { classes: string; css: string; script: string } {
  const classes = str(o, 'classes', `${prefix}.classes`, errors)
  const css = str(o, 'css', `${prefix}.css`, errors)
  const script = str(o, 'script', `${prefix}.script`, errors)
  if (!errors[`${prefix}.classes`]) {
    checkClasses(classes, `${prefix}.classes`, errors)
  }
  if (!errors[`${prefix}.css`]) {
    checkBytes(css, CSS_MAX_BYTES, 'CSS', `${prefix}.css`, errors)
  }
  if (!errors[`${prefix}.script`]) {
    checkBytes(script, SCRIPT_MAX_BYTES, 'Script', `${prefix}.script`, errors)
  }
  return { classes, css, script }
}

function checkFields(
  raw: unknown,
  prefix: string,
  errors: ValidationErrors,
): TemplateField[] {
  if (raw === undefined || raw === null) return []
  if (!Array.isArray(raw)) {
    errors[prefix] = 'Fields must be a list'
    return []
  }
  const seen = new Set<string>()
  const out: TemplateField[] = []
  raw.forEach((f, i) => {
    const p = `${prefix}.${i}`
    if (!isObj(f)) {
      errors[p] = 'Invalid field'
      return
    }
    const name = typeof f.name === 'string' ? f.name : ''
    if (!FIELD_NAME_PATTERN.test(name)) {
      errors[`${p}.name`] =
        'Field name must start with a lowercase letter, use only letters and digits, and be at most 40 characters'
    } else if (seen.has(name)) {
      errors[`${p}.name`] = 'Field names must be unique'
    }
    seen.add(name)
    const label = typeof f.label === 'string' ? f.label : ''
    if (label.length < 1) errors[`${p}.label`] = 'Label is required'
    else if (label.length > FIELD_LABEL_MAX) {
      errors[`${p}.label`] =
        `Label must be ${FIELD_LABEL_MAX} characters or fewer`
    }
    const type = f.type
    if (!FIELD_TYPES.includes(type as FieldType)) {
      errors[`${p}.type`] = 'Field type must be text, longText or photo'
    }
    out.push({ name, label, type: type as FieldType })
  })
  return out
}

function checkBlock(
  raw: unknown,
  index: number,
  seenIds: Set<string>,
  errors: ValidationErrors,
): TemplateBlock | null {
  const p = `blocks.${index}`
  if (!isObj(raw)) {
    errors[p] = 'Invalid block'
    return null
  }
  const id = typeof raw.id === 'string' ? raw.id : ''
  if (!UUID_PATTERN.test(id)) errors[`${p}.id`] = 'Block id must be a UUID'
  else if (seenIds.has(id.toLowerCase())) {
    errors[`${p}.id`] = 'Block ids must be unique'
  }
  seenIds.add(id.toLowerCase())

  if (raw.position !== index) {
    errors[`${p}.position`] = `Position must be ${index}`
  }

  const type = raw.type
  if (!BLOCK_TYPES.includes(type as BlockType)) {
    errors[`${p}.type`] = 'Unknown block type'
  }

  const name = typeof raw.name === 'string' ? raw.name : ''
  if (name.length < 1) errors[`${p}.name`] = 'Name is required'
  else if (name.length > BLOCK_NAME_MAX) {
    errors[`${p}.name`] = `Name must be ${BLOCK_NAME_MAX} characters or fewer`
  }

  const { classes, css, script } = checkCode(raw, p, errors)

  const block: TemplateBlock = {
    id,
    position: index,
    type: type as BlockType,
    name,
    classes,
    css,
    compiledCss: '',
    script,
  }

  if (type === 'custom') {
    const markup = str(raw, 'markup', `${p}.markup`, errors)
    if (!errors[`${p}.markup`]) {
      checkBytes(markup, MARKUP_MAX_BYTES, 'Markup', `${p}.markup`, errors)
    }
    block.markup = markup
    block.fields = checkFields(raw.fields, `${p}.fields`, errors)
  } else if (BLOCK_TYPES.includes(type as BlockType)) {
    const hasMarkup = typeof raw.markup === 'string' && raw.markup !== ''
    const hasFields = Array.isArray(raw.fields) && raw.fields.length > 0
    if (hasMarkup) {
      errors[`${p}.markup`] = 'Only custom blocks have markup'
    }
    if (hasFields) {
      errors[`${p}.fields`] = 'Only custom blocks have fields'
    }
  }
  return block
}

/**
 * Validates the full Template write payload. `compiledCss` from the client is
 * ignored and returned empty: the server recomputes it (ADR 0011).
 */
export function validateTemplateDefinition(input: unknown): ValidationResult {
  const errors: ValidationErrors = {}
  if (!isObj(input)) return { ok: false, errors: { '': 'Invalid template' } }

  const name = typeof input.name === 'string' ? input.name : ''
  if (name.trim().length < 1) errors.name = 'Name is required'
  else if (name.length > NAME_MAX) {
    errors.name = `Name must be ${NAME_MAX} characters or fewer`
  }

  const description = str(input, 'description', 'description', errors)
  if (!errors.description && description.length > DESCRIPTION_MAX) {
    errors.description = `Description must be ${DESCRIPTION_MAX} characters or fewer`
  }

  const def = input.definition
  let wrapper = { classes: '', css: '', compiledCss: '', script: '' }
  const blocks: TemplateBlock[] = []
  if (!isObj(def)) {
    errors.definition = 'Definition is required'
  } else {
    if (def.version !== 1) errors.version = 'Unsupported definition version'
    if (!isObj(def.wrapper)) {
      errors.wrapper = 'Wrapper is required'
    } else {
      const w = checkCode(def.wrapper, 'wrapper', errors)
      wrapper = { ...w, compiledCss: '' }
    }
    if (!Array.isArray(def.blocks)) {
      errors.blocks = 'Blocks must be a list'
    } else if (def.blocks.length > MAX_BLOCKS) {
      errors.blocks = `A template can have up to ${MAX_BLOCKS} blocks`
    } else {
      const seenIds = new Set<string>()
      def.blocks.forEach((b, i) => {
        const block = checkBlock(b, i, seenIds, errors)
        if (block) blocks.push(block)
      })
    }
  }

  if (Object.keys(errors).length > 0) return { ok: false, errors }
  return {
    ok: true,
    value: { name, description, definition: { version: 1, wrapper, blocks } },
  }
}
