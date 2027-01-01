import { describe, expect, it } from 'vitest'
import {
  barState,
  buildSteps,
  findStepIndex,
  LAST_STEP_TEXT,
  parseStep,
  stepPath,
} from './wizard-steps'

const blocks = [
  { id: 'b1', name: 'Hero' },
  { id: 'b2', name: 'Gallery' },
]

describe('buildSteps', () => {
  it('orders Details, Wrapper, then one step per Block', () => {
    expect(buildSteps(blocks).map((s) => s.label)).toEqual([
      'Details',
      'Wrapper',
      'Block 1 · Hero',
      'Block 2 · Gallery',
    ])
  })

  it('follows the Block order after a move', () => {
    const moved = buildSteps([blocks[1], blocks[0]]).map((s) => s.label)
    expect(moved.slice(2)).toEqual(['Block 1 · Gallery', 'Block 2 · Hero'])
  })

  it('adds the "Add your first Block" step when there are no Blocks', () => {
    const steps = buildSteps([])
    expect(steps.map((s) => s.kind)).toEqual(['details', 'wrapper', 'empty'])
    expect(steps[2].label).toBe('Add your first Block')
  })

  it('labels a blank Block name as Untitled', () => {
    expect(buildSteps([{ id: 'x', name: '  ' }])[2].label).toBe(
      'Block 1 · Untitled',
    )
  })
})

describe('stepPath and parseStep', () => {
  const steps = buildSteps(blocks)
  it('builds a path for each step', () => {
    expect(steps.map((s) => stepPath('t1', s))).toEqual([
      '/admin/templates/t1/details',
      '/admin/templates/t1/wrapper',
      '/admin/templates/t1/blocks/b1',
      '/admin/templates/t1/blocks/b2',
    ])
    expect(stepPath(null, steps[0])).toBe('/admin/templates/new/details')
    expect(stepPath('t1', buildSteps([])[2])).toBe('/admin/templates/t1/blocks')
  })

  it('round-trips paths', () => {
    for (const [i, s] of steps.entries()) {
      const cur = parseStep(stepPath('t1', s))!
      expect(findStepIndex(steps, cur)).toBe(i)
    }
    expect(parseStep('/admin/templates/t1/blocks')).toEqual({ kind: 'empty' })
    expect(parseStep('/admin/templates/t1')).toBeNull()
  })

  it('finds no index for an unknown block', () => {
    expect(findStepIndex(steps, { kind: 'block', blockId: 'zz' })).toBe(-1)
  })
})

describe('barState', () => {
  const steps = buildSteps(blocks)
  const last = steps.length - 1

  it('disables Back on Details only', () => {
    expect(barState(steps, 0, { readOnly: false }).backDisabled).toBe(true)
    expect(barState(steps, 1, { readOnly: false }).backDisabled).toBe(false)
  })

  it('disables Next with a description on the last Block step', () => {
    const bar = barState(steps, last, { readOnly: false })
    expect(bar.nextDisabled).toBe(true)
    expect(bar.nextDescription).toBe(LAST_STEP_TEXT)
    expect(barState(steps, 1, { readOnly: false }).nextDisabled).toBe(false)
  })

  it('disables Next on the "Add your first Block" step and offers no Submit', () => {
    const empty = buildSteps([])
    const bar = barState(empty, 2, { readOnly: false })
    expect(bar.nextDisabled).toBe(true)
    expect(bar.showSubmit).toBe(false)
  })

  it('shows Submit only on the last Block step of an editable Template', () => {
    const shown = steps.map(
      (_, i) => barState(steps, i, { readOnly: false }).showSubmit,
    )
    expect(shown).toEqual([false, false, false, true])
    expect(barState(steps, last, { readOnly: true }).showSubmit).toBe(false)
  })

  it('disables Save only when read-only', () => {
    expect(barState(steps, 0, { readOnly: true }).saveDisabled).toBe(true)
    expect(barState(steps, 0, { readOnly: false }).saveDisabled).toBe(false)
  })
})
