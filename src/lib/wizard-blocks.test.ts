import { describe, expect, it } from 'vitest'
import {
  BLOCK_LIMIT_TEXT,
  addBlock,
  blockToOpenAfterRemove,
  canAddBlock,
  moveBlock,
  removeBlock,
} from './wizard-blocks'
import type {
  TemplateBlock,
  ValidDefinition,
} from '../server/templates/definition'

const blk = (id: string, position = 0): TemplateBlock => ({
  id,
  position,
  type: 'text',
  name: id,
  classes: '',
  css: '',
  compiledCss: '',
  script: '',
})
const defOf = (...ids: string[]): ValidDefinition => ({
  version: 1,
  wrapper: { classes: '', css: '', compiledCss: '', script: '' },
  blocks: ids.map((id, i) => blk(id, i)),
})
const ids = (d: ValidDefinition | null) => d?.blocks.map((b) => b.id)
const positions = (d: ValidDefinition | null) =>
  d?.blocks.map((b) => b.position)

describe('wizard-blocks', () => {
  it('adds a Block last with its position', () => {
    const d = addBlock(defOf('a', 'b'), blk('c', 99))
    expect(ids(d)).toEqual(['a', 'b', 'c'])
    expect(positions(d)).toEqual([0, 1, 2])
  })

  it('refuses to add at 20 Blocks and allows 19', () => {
    const many = (n: number) =>
      defOf(...Array.from({ length: n }, (_, i) => `b${i}`))
    expect(canAddBlock(19)).toBe(true)
    expect(canAddBlock(20)).toBe(false)
    expect(addBlock(many(19), blk('x'))?.blocks).toHaveLength(20)
    expect(addBlock(many(20), blk('x'))).toBeNull()
    expect(BLOCK_LIMIT_TEXT).toBe('A template can have up to 20 blocks')
  })

  it('removes a Block and renumbers', () => {
    const d = removeBlock(defOf('a', 'b', 'c'), 'b')
    expect(ids(d)).toEqual(['a', 'c'])
    expect(positions(d)).toEqual([0, 1])
    expect(removeBlock(defOf('a'), 'zzz')).toBeNull()
    expect(ids(removeBlock(defOf('a'), 'a'))).toEqual([])
  })

  it('moves up and down, renumbering, and refuses at the ends', () => {
    expect(ids(moveBlock(defOf('a', 'b', 'c'), 'c', -1))).toEqual([
      'a',
      'c',
      'b',
    ])
    expect(positions(moveBlock(defOf('a', 'b', 'c'), 'a', 1))).toEqual([
      0, 1, 2,
    ])
    expect(ids(moveBlock(defOf('a', 'b', 'c'), 'a', 1))).toEqual([
      'b',
      'a',
      'c',
    ])
    expect(moveBlock(defOf('a', 'b'), 'a', -1)).toBeNull()
    expect(moveBlock(defOf('a', 'b'), 'b', 1)).toBeNull()
    expect(moveBlock(defOf('a', 'b'), 'nope', 1)).toBeNull()
  })

  it('does not mutate its input', () => {
    const d = defOf('a', 'b')
    moveBlock(d, 'a', 1)
    removeBlock(d, 'a')
    addBlock(d, blk('c'))
    expect(ids(d)).toEqual(['a', 'b'])
  })

  it('picks the Block to open after a removal', () => {
    const d = defOf('a', 'b', 'c')
    expect(blockToOpenAfterRemove(d, 'b')).toBe('c')
    expect(blockToOpenAfterRemove(d, 'c')).toBe('b')
    expect(blockToOpenAfterRemove(defOf('a'), 'a')).toBeNull()
  })
})
