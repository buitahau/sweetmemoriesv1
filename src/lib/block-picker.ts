// Pure logic for the Add Block picker (default-blocks task 05): the 7 options and the
// new Block each one creates. No I/O, no React. Built-in Blocks store no markup or
// fields (the code owns them); Hero and Custom are `custom` Blocks.
import { HERO_PRESET } from '../server/render/presets'
import type { BlockType, TemplateBlock } from '../server/templates/definition'

export type BlockOptionId =
  'text' | 'timeline' | 'gallery' | 'carousel' | 'photoGrid' | 'hero' | 'custom'

export type BlockOption = {
  id: BlockOptionId
  label: string
  description: string
}

export const BLOCK_OPTIONS: readonly BlockOption[] = [
  {
    id: 'text',
    label: 'Text',
    description: 'A heading and a paragraph of text.',
  },
  {
    id: 'timeline',
    label: 'Timeline',
    description: 'Dated entries in order, each with a title and text.',
  },
  {
    id: 'gallery',
    label: 'Gallery',
    description: 'A set of six photos shown together.',
  },
  {
    id: 'carousel',
    label: 'Carousel',
    description: 'Photos that scroll sideways, one after another.',
  },
  {
    id: 'photoGrid',
    label: '3×3 Photo Grid',
    description: 'Nine photos in a square grid.',
  },
  {
    id: 'hero',
    label: 'Hero',
    description: 'A cover photo with a title and subtitle. Fully editable.',
  },
  {
    id: 'custom',
    label: 'Custom (blank)',
    description: 'Start empty and add your own fields and markup.',
  },
]

const BUILT_IN_TYPES: ReadonlySet<BlockOptionId> = new Set([
  'text',
  'timeline',
  'gallery',
  'carousel',
  'photoGrid',
])

/** The new Block for a picker option, with a fresh id. The caller sets nothing else. */
export function createBlockFromOption(
  option: BlockOptionId,
  position: number,
  newId: () => string = () => crypto.randomUUID(),
): TemplateBlock {
  const base = {
    id: newId(),
    position,
    classes: '',
    css: '',
    compiledCss: '',
    script: '',
  }
  const option_ = BLOCK_OPTIONS.find((o) => o.id === option)
  if (!option_) throw new Error(`Unknown Block option: ${option}`)
  if (BUILT_IN_TYPES.has(option)) {
    return { ...base, type: option as BlockType, name: option_.label }
  }
  if (option === 'hero') {
    return {
      ...base,
      type: 'custom',
      name: HERO_PRESET.name,
      classes: HERO_PRESET.classes,
      css: HERO_PRESET.css,
      script: HERO_PRESET.script,
      markup: HERO_PRESET.markup,
      fields: HERO_PRESET.fields.map((f) => ({ ...f })),
    }
  }
  return { ...base, type: 'custom', name: 'Custom', markup: '', fields: [] }
}
