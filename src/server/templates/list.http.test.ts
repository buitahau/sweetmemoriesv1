import { beforeEach, describe, expect, it, vi } from 'vitest'

const listTemplatesMock = vi.fn()
vi.mock('./list', () => ({
  listTemplates: (r: Request) => listTemplatesMock(r),
}))

import { templateListGet, templateListMethodNotAllowed } from './list.http'

const req = new Request('http://localhost:3000/api/admin/templates')

beforeEach(() => {
  listTemplatesMock.mockReset()
})

describe('templateListGet', () => {
  it('returns 200 JSON with the list, no-store and noindex', async () => {
    const items = [
      {
        id: 'a',
        name: 'Garden Party',
        status: 'draft',
        blockCount: 3,
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
    ]
    listTemplatesMock.mockResolvedValue(items)
    const res = await templateListGet(req)
    expect(res.status).toBe(200)
    expect(res.headers.get('cache-control')).toContain('no-store')
    expect(res.headers.get('x-robots-tag')).toBe('noindex')
    expect(res.headers.get('set-cookie')).toBeNull()
    expect(await res.json()).toEqual(items)
  })

  it('returns an empty array for no Templates', async () => {
    listTemplatesMock.mockResolvedValue([])
    const res = await templateListGet(req)
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual([])
  })

  it.each([401, 403])('passes a thrown %i Response through', async (status) => {
    listTemplatesMock.mockImplementation(async () => {
      throw new Response('{}', { status })
    })
    const res = await templateListGet(req)
    expect(res.status).toBe(status)
  })

  it('maps unexpected errors to a bare 500 without detail', async () => {
    listTemplatesMock.mockImplementation(async () => {
      throw new Error('secret db password')
    })
    const res = await templateListGet(req)
    expect(res.status).toBe(500)
    expect(await res.text()).not.toContain('secret')
  })
})

describe('templateListMethodNotAllowed', () => {
  it('returns 405 with Allow GET', () => {
    const res = templateListMethodNotAllowed()
    expect(res.status).toBe(405)
    expect(res.headers.get('allow')).toBe('GET')
  })
})
