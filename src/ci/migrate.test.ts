import { describe, expect, it, vi } from 'vitest'
import { describeError, runWithRetry } from './migrate'

describe('describeError', () => {
  it('includes message, code, detail and causes', () => {
    const err = Object.assign(new Error('boom', { cause: { message: 'socket closed', code: 'ECONNRESET' } }), {
      code: '42501',
      detail: 'permission denied',
    })
    const text = describeError(err)
    expect(text).toContain('boom')
    expect(text).toContain('code=42501')
    expect(text).toContain('detail=permission denied')
    expect(text).toContain('socket closed')
    expect(text).toContain('code=ECONNRESET')
  })
})

describe('runWithRetry', () => {
  const sleep = () => Promise.resolve()
  it('retries then succeeds, logging each failure', async () => {
    const log = vi.fn()
    const run = vi.fn().mockRejectedValueOnce(new Error('ws')).mockResolvedValueOnce(undefined)
    await runWithRetry(run, { log, sleep })
    expect(run).toHaveBeenCalledTimes(2)
    expect(log).toHaveBeenCalledWith(expect.stringContaining('attempt 1/3 failed: Error ws'))
  })
  it('rethrows after the last attempt', async () => {
    const log = vi.fn()
    const run = vi.fn().mockRejectedValue(new Error('nope'))
    await expect(runWithRetry(run, { log, sleep, attempts: 3 })).rejects.toThrow('nope')
    expect(run).toHaveBeenCalledTimes(3)
    expect(log).toHaveBeenCalledTimes(3)
  })
})
