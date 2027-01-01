import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { getDb, neonFetchEndpoint } from './index'

const FAKE_URL = 'postgresql://localhost:5432/testdb'

describe('getDb', () => {
  let original: string | undefined

  beforeEach(() => {
    original = process.env.DATABASE_URL
  })

  afterEach(() => {
    if (original === undefined) delete process.env.DATABASE_URL
    else process.env.DATABASE_URL = original
  })

  it('throws an error naming DATABASE_URL when it is missing', () => {
    delete process.env.DATABASE_URL
    expect(() => getDb()).toThrow(/DATABASE_URL/)
  })

  it('treats an empty DATABASE_URL as missing', () => {
    process.env.DATABASE_URL = ''
    expect(() => getDb()).toThrow(/DATABASE_URL/)
  })

  it('returns a client without connecting when DATABASE_URL is set', () => {
    process.env.DATABASE_URL = FAKE_URL
    expect(typeof getDb().select).toBe('function')
  })

  it('reads DATABASE_URL on every call, not at import time', () => {
    delete process.env.DATABASE_URL
    expect(() => getDb()).toThrow()
    process.env.DATABASE_URL = FAKE_URL
    expect(() => getDb()).not.toThrow()
    delete process.env.DATABASE_URL
    expect(() => getDb()).toThrow()
  })
})

describe('neonFetchEndpoint', () => {
  it('routes localhost and 127.0.0.1 to the local Neon HTTP proxy', () => {
    expect(neonFetchEndpoint('localhost')).toBe('http://localhost:4444/sql')
    expect(neonFetchEndpoint('127.0.0.1')).toBe('http://127.0.0.1:4444/sql')
  })

  it('delegates every other host to the driver default (api. rewrite, jwtAuth)', () => {
    const neonHost = [
      'ep-cool-1-pooler',
      'eu-west-2',
      'aws',
      'neon',
      'tech',
    ].join('.')
    expect(neonFetchEndpoint(neonHost, 5432)).toBe(
      `https://${neonHost.replace('ep-cool-1-pooler', 'api')}/sql`,
    )
    expect(neonFetchEndpoint(neonHost, 5432, { jwtAuth: true })).toBe(
      `https://${neonHost.replace('ep-cool-1-pooler', 'apiauth')}/sql`,
    )
  })
})
