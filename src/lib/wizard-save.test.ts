import { describe, expect, it, vi } from 'vitest'
import {
  CONFLICT_MESSAGE,
  NOT_EDITABLE_MESSAGE,
  SAVE_FAILED_MESSAGE,
  initialState,
  isDirty,
  isLocked,
  isReadOnly,
  readOnlyNotice,
  keepEdits,
  saveAndMove,
  shouldBlockLeave,
  NOT_FOUND_MESSAGE,
  saveDraft,
} from './wizard-save'
import type { SaveFn } from './wizard-save'
import type { SaveDraftResult } from '../server/templates/save'

const def = {
  version: 1 as const,
  wrapper: { classes: '', css: '', compiledCss: '', script: '' },
  blocks: [],
}
const existing = (status: 'draft' | 'in_review' | 'approved' = 'draft') =>
  initialState({
    id: 't1',
    revision: 3,
    status,
    name: 'Garden Party',
    description: '',
    definition: def,
  })
const path = (id: string | null) => `/admin/templates/${id}/wrapper`
const saveWith = (r: SaveDraftResult) => vi.fn<SaveFn>(async () => r)

describe('saveDraft', () => {
  it('creates without id or revision when the Template is new', async () => {
    const save = saveWith({ ok: true, id: 'new1', revision: 0 })
    const s = initialState(null)
    s.draft = { ...s.draft, name: 'Garden Party' }
    const next = await saveDraft(s, save)
    expect(save.mock.calls[0][0]).not.toHaveProperty('id')
    expect(next.id).toBe('new1')
    expect(next.revision).toBe(0)
    expect(next.message).toEqual({ kind: 'success', text: 'Saved' })
    expect(isDirty(next)).toBe(false)
  })

  it('sends the latest revision and keeps the new one after every save', async () => {
    const save = vi
      .fn<SaveFn>()
      .mockResolvedValueOnce({ ok: true, id: 't1', revision: 4 })
      .mockResolvedValueOnce({ ok: true, id: 't1', revision: 5 })
    const a = await saveDraft(existing(), save)
    const b = await saveDraft(a, save)
    expect(save.mock.calls[0][0]).toMatchObject({
      id: 't1',
      expectedRevision: 3,
    })
    expect(save.mock.calls[1][0]).toMatchObject({ expectedRevision: 4 })
    expect(b.revision).toBe(5)
  })

  it('shows the conflict message with a Reload action', async () => {
    const next = await saveDraft(
      existing(),
      saveWith({ ok: false, error: 'conflict' }),
    )
    expect(next.message).toEqual({ kind: 'error', text: CONFLICT_MESSAGE })
    expect(next.needsReload).toBe(true)
    expect(next.revision).toBe(3)
  })

  it('shows not_editable and turns read-only', async () => {
    const next = await saveDraft(
      existing(),
      saveWith({ ok: false, error: 'not_editable', status: 'in_review' }),
    )
    expect(next.message?.text).toBe(NOT_EDITABLE_MESSAGE)
    expect(isReadOnly(next.status)).toBe(true)
    expect(next.needsReload).toBe(true)
  })

  it('locks the wizard when the Template no longer exists', async () => {
    const next = await saveDraft(
      existing(),
      saveWith({ ok: false, error: 'not_found' }),
    )
    expect(next.message?.text).toBe(NOT_FOUND_MESSAGE)
    expect(next.missing).toBe(true)
    expect(isLocked(next)).toBe(true)
    expect(
      shouldBlockLeave({ ...next, draft: { ...next.draft, name: 'x' } }),
    ).toBe(false)
  })

  it('keeps validation errors by field', async () => {
    const next = await saveDraft(
      existing(),
      saveWith({
        ok: false,
        error: 'validation',
        errors: { name: 'Name is required' },
      }),
    )
    expect(next.errors).toEqual({ name: 'Name is required' })
    expect(next.message?.kind).toBe('error')
  })

  it('maps a thrown error to a generic message and keeps the state', async () => {
    const save = vi
      .fn<SaveFn>()
      .mockRejectedValue(new Response(null, { status: 403 }))
    const next = await saveDraft(existing(), save)
    expect(next.message?.text).toBe(SAVE_FAILED_MESSAGE)
    expect(next.revision).toBe(3)
  })
})

describe('saveAndMove', () => {
  it('on a new Template always creates, then navigates to the new id', async () => {
    const save = saveWith({ ok: true, id: 'new1', revision: 0 })
    const r = await saveAndMove(initialState(null), save, path)
    expect(save).toHaveBeenCalledOnce()
    expect(r.navigateTo).toBe('/admin/templates/new1/wrapper')
  })

  it('does not navigate when the new Template fails validation', async () => {
    const save = saveWith({
      ok: false,
      error: 'validation',
      errors: { name: 'Name is required' },
    })
    const r = await saveAndMove(initialState(null), save, path)
    expect(r.navigateTo).toBeNull()
    expect(r.state.errors.name).toBe('Name is required')
  })

  it('saves a dirty draft before navigating', async () => {
    const save = saveWith({ ok: true, id: 't1', revision: 4 })
    const s = existing()
    s.draft = { ...s.draft, name: 'Changed' }
    const r = await saveAndMove(s, save, path)
    expect(save).toHaveBeenCalledOnce()
    expect(r.navigateTo).toBe('/admin/templates/t1/wrapper')
    expect(r.state.revision).toBe(4)
  })

  it('skips the save when nothing changed', async () => {
    const save = saveWith({ ok: true, id: 't1', revision: 4 })
    const r = await saveAndMove(existing(), save, path)
    expect(save).not.toHaveBeenCalled()
    expect(r.navigateTo).toBe('/admin/templates/t1/wrapper')
  })

  it('stays put on a conflict', async () => {
    const s = existing()
    s.draft = { ...s.draft, name: 'Changed' }
    const r = await saveAndMove(
      s,
      saveWith({ ok: false, error: 'conflict' }),
      path,
    )
    expect(r.navigateTo).toBeNull()
    expect(r.state.needsReload).toBe(true)
  })

  it.each(['in_review', 'approved'] as const)(
    'navigates without saving when %s',
    async (status) => {
      const save = saveWith({ ok: true, id: 't1', revision: 4 })
      const s = existing(status)
      s.draft = { ...s.draft, name: 'Changed' }
      const r = await saveAndMove(s, save, path)
      expect(save).not.toHaveBeenCalled()
      expect(r.navigateTo).toBe('/admin/templates/t1/wrapper')
    },
  )
})

describe('keepEdits', () => {
  it('keeps an edit made while the save was in flight and takes the new revision', async () => {
    const before = existing()
    before.draft = { ...before.draft, name: 'Sent' }
    const result = await saveDraft(
      before,
      saveWith({ ok: true, id: 't1', revision: 4 }),
    )
    // The Admin types while the request is out.
    const current = { ...before, draft: { ...before.draft, name: 'Sent plus' } }
    const next = keepEdits(current, result)
    expect(next.draft.name).toBe('Sent plus')
    expect(next.saved.name).toBe('Sent')
    expect(next.revision).toBe(4)
    expect(isDirty(next)).toBe(true)
  })
})

describe('shouldBlockLeave', () => {
  it('blocks only for a dirty, editable Template', () => {
    const clean = existing()
    const dirty = { ...clean, draft: { ...clean.draft, name: 'Changed' } }
    expect(shouldBlockLeave(clean)).toBe(false)
    expect(shouldBlockLeave(dirty)).toBe(true)
    expect(shouldBlockLeave({ ...dirty, status: 'in_review' as const })).toBe(
      false,
    )
  })
})

describe('readOnlyNotice', () => {
  it('names the status for a locked Template', () => {
    expect(readOnlyNotice('approved')).toBe(
      'This template is approved and cannot be edited',
    )
    expect(readOnlyNotice('in_review')).toBe('This template is in review')
  })

  it('is empty for an editable Template', () => {
    expect(readOnlyNotice('draft')).toBe('')
    expect(readOnlyNotice('rejected')).toBe('')
  })
})
