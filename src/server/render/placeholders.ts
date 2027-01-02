// Deterministic placeholder data for previews (default-blocks task 04). Pure: the same
// input always gives the same output, no randomness, no clock, no I/O. Photos are the
// 9 bundled files in `public/placeholders/`, served by the Worker, so a preview makes
// no third-party request.
import { BUILT_IN_BLOCKS, isBuiltInType } from './builtin'
import { PHOTO_PREFIX, type FieldValue, type PhotoValue } from './render'
import type {
  FieldType,
  TemplateBlock,
  TemplateField,
} from '../templates/definition'

export const PLACEHOLDER_PHOTO_COUNT = 9

const WORDS = (
  'lorem ipsum dolor sit amet consectetur adipiscing elit sed do eiusmod tempor ' +
  'incididunt ut labore et dolore magna aliqua enim minim veniam quis nostrud'
).split(' ')

/** `n` lorem words starting at word `offset`, wrapping around. */
function words(n: number, offset: number): string {
  return Array.from(
    { length: n },
    (_, i) => WORDS[(offset + i) % WORDS.length],
  ).join(' ')
}

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

/** Photo `index` (1-based, wraps over the 9 bundled photos). */
export function placeholderPhoto(index: number): PhotoValue {
  const n = (((((Math.trunc(index) || 1) - 1) % 9) + 9) % 9) + 1
  return { url: `${PHOTO_PREFIX}${n}.jpg`, alt: `Placeholder photo ${n}` }
}

/** All 9 bundled photo URLs, in order. */
export const PLACEHOLDER_PHOTOS: readonly PhotoValue[] = Array.from(
  { length: PLACEHOLDER_PHOTO_COUNT },
  (_, i) => placeholderPhoto(i + 1),
)

/** Lorem for one field type. `seed` varies the text between fields. */
export function placeholderValue(type: FieldType, seed = 0): FieldValue {
  const s = Math.abs(Math.trunc(seed)) || 0
  if (type === 'photo') return placeholderPhoto(s + 1)
  if (type === 'longText') {
    return `${capitalize(words(14, s * 3))}. ${capitalize(words(10, s * 3 + 5))}.`
  }
  return capitalize(words(3, s * 2))
}

/** Placeholder values for every field, keyed by field name. */
export function placeholderDataForFields(
  fields: readonly TemplateField[],
): Record<string, FieldValue> {
  let photos = 0
  return Object.fromEntries(
    fields.map((f, i) => [
      f.name,
      placeholderValue(f.type, f.type === 'photo' ? photos++ : i),
    ]),
  )
}

/** Placeholder values for a Block: built-in spec fields, or its own custom fields. */
export function placeholderDataForBlock(
  block: Pick<TemplateBlock, 'type' | 'fields'>,
): Record<string, FieldValue> {
  const fields = isBuiltInType(block.type)
    ? BUILT_IN_BLOCKS[block.type].fields
    : (block.fields ?? [])
  return placeholderDataForFields(fields)
}

/** `RenderData` for all Blocks of a Template, keyed by Block id. */
export function placeholderRenderData(
  blocks: readonly Pick<TemplateBlock, 'id' | 'type' | 'fields'>[],
): Record<string, Record<string, FieldValue>> {
  return Object.fromEntries(
    blocks.map((b) => [b.id, placeholderDataForBlock(b)]),
  )
}
