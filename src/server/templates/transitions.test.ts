import { describe, expect, it } from 'vitest'
import { TEMPLATE_STATUSES } from '../db/schema/template'
import { allowedFrom, nextStatus, type TemplateAction } from './transitions'

describe('template transitions', () => {
  it('allows submit only from draft and rejected', () => {
    expect(nextStatus('draft', 'submit')).toBe('in_review')
    expect(nextStatus('rejected', 'submit')).toBe('in_review')
    expect(nextStatus('in_review', 'submit')).toBeNull()
    expect(nextStatus('approved', 'submit')).toBeNull()
    expect([...allowedFrom('submit')].sort()).toEqual(['draft', 'rejected'])
  })

  it('no action from any status yields approved', () => {
    const actions: TemplateAction[] = ['submit']
    for (const a of actions) {
      for (const s of TEMPLATE_STATUSES) {
        expect(nextStatus(s, a)).not.toBe('approved')
      }
    }
  })
})
