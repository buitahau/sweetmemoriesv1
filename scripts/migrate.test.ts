import { describe, expect, it, vi } from 'vitest'
import { applyMigrations, describeError, main, MIGRATIONS_FOLDER, resolveUrl, runWithRetry } from './migrate'
import type { MigrateSql, Migration } from './migrate'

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

describe('resolveUrl', () => {
  it('prefers DATABASE_MIGRATE_URL, falls back to DATABASE_URL', () => {
    expect(resolveUrl({ DATABASE_MIGRATE_URL: 'a', DATABASE_URL: 'b' })).toBe('a')
    expect(resolveUrl({ DATABASE_URL: 'b' })).toBe('b')
  })
  it('throws a clear error when neither is set', () => {
    expect(() => resolveUrl({})).toThrow('Neither DATABASE_MIGRATE_URL nor DATABASE_URL is set.')
  })
})

function fakeSql(lastCreatedAt?: number) {
  const calls: Array<string> = []
  const txnCalls: Array<{ text: string; params?: Array<unknown> }> = []
  const tag = vi.fn(async (strings: TemplateStringsArray) => {
    const text = strings.join('?')
    calls.push(text)
    return text.startsWith('select') && lastCreatedAt !== undefined ? [{ created_at: lastCreatedAt }] : []
  })
  const sql = Object.assign(tag, {
    query: vi.fn(),
    transaction: vi.fn(async (fn: (t: unknown) => Array<unknown>) =>
      fn({
        query: (text: string, params?: Array<unknown>) => {
          txnCalls.push({ text, params })
          return {}
        },
      }),
    ),
  }) as unknown as MigrateSql
  return { sql, calls, txnCalls }
}

const migs: Array<Migration> = [
  { sql: ['CREATE TABLE a ()', 'CREATE TABLE b ()'], hash: 'h1', folderMillis: 100 },
  { sql: ['CREATE TABLE c ()'], hash: 'h2', folderMillis: 200 },
]

describe('applyMigrations', () => {
  it('runs all statements and bookkeeping rows in a single transaction', async () => {
    const { sql, txnCalls } = fakeSql()
    expect(await applyMigrations(sql, migs)).toBe(2)
    expect((sql as unknown as { transaction: ReturnType<typeof vi.fn> }).transaction).toHaveBeenCalledTimes(1)
    expect(txnCalls.map((c) => c.text.split(' ').slice(0, 3).join(' '))).toEqual([
      'CREATE TABLE a',
      'CREATE TABLE b',
      'insert into drizzle.__drizzle_migrations',
      'CREATE TABLE c',
      'insert into drizzle.__drizzle_migrations',
    ])
    expect(txnCalls[2].params).toEqual(['h1', 100])
  })
  it('skips migrations already applied and does not open a transaction when nothing is pending', async () => {
    const one = fakeSql(100)
    expect(await applyMigrations(one.sql, migs)).toBe(1)
    expect(one.txnCalls.some((c) => c.text.includes('TABLE a'))).toBe(false)
    const none = fakeSql(200)
    expect(await applyMigrations(none.sql, migs)).toBe(0)
    expect((none.sql as unknown as { transaction: ReturnType<typeof vi.fn> }).transaction).not.toHaveBeenCalled()
  })
})

describe('main', () => {
  it('fails with a clear message when no URL is set, before connecting', async () => {
    const connect = vi.fn()
    await expect(main({}, { connect })).rejects.toThrow(/DATABASE_MIGRATE_URL/)
    expect(connect).not.toHaveBeenCalled()
  })
  it('reads the committed ./drizzle folder, connects with the URL and applies inside the retry', async () => {
    const { sql } = fakeSql()
    const connect = vi.fn(() => sql)
    const read = vi.fn(() => migs)
    const retry = vi.fn(async (run: () => Promise<void>) => run())
    await main({ DATABASE_URL: 'postgres://fallback' }, { connect, read, retry })
    expect(read).toHaveBeenCalledWith(MIGRATIONS_FOLDER)
    expect(MIGRATIONS_FOLDER).toBe('./drizzle')
    expect(connect).toHaveBeenCalledWith('postgres://fallback')
    expect(retry).toHaveBeenCalledTimes(1)
  })
  it('reads the real committed migrations without error', async () => {
    const { sql } = fakeSql(Number.MAX_SAFE_INTEGER)
    await main({ DATABASE_MIGRATE_URL: 'x' }, { connect: () => sql })
  })
})
