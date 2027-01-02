// Pure logic for adding, removing and reordering Blocks in the Template wizard
// (template-wizard task 07). No I/O, no React. Every result renumbers `position`
// so it always matches the array order.
import { MAX_BLOCKS } from '../server/templates/definition'
import type {
  TemplateBlock,
  ValidDefinition,
} from '../server/templates/definition'

export const BLOCK_LIMIT_TEXT = `A template can have up to ${MAX_BLOCKS} blocks`

export function canAddBlock(count: number): boolean {
  return count < MAX_BLOCKS
}

function withBlocks(
  def: ValidDefinition,
  blocks: TemplateBlock[],
): ValidDefinition {
  return {
    ...def,
    blocks: blocks.map((b, position) => ({ ...b, position })),
  }
}

/** Appends `block` as the last Block. Returns `null` at the Block limit. */
export function addBlock(
  def: ValidDefinition,
  block: TemplateBlock,
): ValidDefinition | null {
  if (!canAddBlock(def.blocks.length)) return null
  return withBlocks(def, [...def.blocks, block])
}

/** Removes the Block with `id`. Returns `null` when there is no such Block. */
export function removeBlock(
  def: ValidDefinition,
  id: string,
): ValidDefinition | null {
  if (!def.blocks.some((b) => b.id === id)) return null
  return withBlocks(
    def,
    def.blocks.filter((b) => b.id !== id),
  )
}

/** Moves a Block one place up (-1) or down (1). Returns `null` at either end or for an unknown id. */
export function moveBlock(
  def: ValidDefinition,
  id: string,
  delta: -1 | 1,
): ValidDefinition | null {
  const from = def.blocks.findIndex((b) => b.id === id)
  const to = from + delta
  if (from < 0 || to < 0 || to >= def.blocks.length) return null
  const blocks = [...def.blocks]
  const [moved] = blocks.splice(from, 1)
  blocks.splice(to, 0, moved)
  return withBlocks(def, blocks)
}

/** The Block to open after removing `id`: the one that takes its place, else the previous one, else none. */
export function blockToOpenAfterRemove(
  def: ValidDefinition,
  id: string,
): string | null {
  const i = def.blocks.findIndex((b) => b.id === id)
  const rest = def.blocks.filter((b) => b.id !== id)
  if (rest.length === 0) return null
  return rest[Math.min(i, rest.length - 1)].id
}
