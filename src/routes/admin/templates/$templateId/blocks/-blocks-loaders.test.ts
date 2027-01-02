import { beforeEach, describe, expect, it, vi } from 'vitest'

const getTemplateForWizard = vi.fn()
vi.mock('../../../../../server/templates/save.fn', () => ({
  getTemplateForWizard: (...a: unknown[]) => getTemplateForWizard(...a),
}))

import { blockLoader } from './$blockId'
import { indexLoader } from './index'

const withBlocks = (...ids: string[]) => ({
  definition: { blocks: ids.map((id) => ({ id })) },
})
const parent = (...ids: string[]) =>
  Promise.resolve({ loaderData: withBlocks(...ids) })
const blockArgs = (p: ReturnType<typeof parent>) => ({
  params: { templateId: 't1', blockId: 'b2' },
  parentMatchPromise: p,
})
const idxArgs = (p: ReturnType<typeof parent>) => ({
  params: { templateId: 't1' },
  parentMatchPromise: p,
})

beforeEach(() => getTemplateForWizard.mockReset())

describe('block loader', () => {
  it('uses the parent data without refetching when it has the Block', async () => {
    await expect(blockLoader(blockArgs(parent('b1', 'b2')))).resolves.toBeNull()
    expect(getTemplateForWizard).not.toHaveBeenCalled()
  })

  it('refetches when the parent is stale and accepts the fresh Block', async () => {
    getTemplateForWizard.mockResolvedValue(withBlocks('b1', 'b2'))
    await expect(blockLoader(blockArgs(parent('b1')))).resolves.toBeNull()
    expect(getTemplateForWizard).toHaveBeenCalledWith({ data: 't1' })
  })

  it('throws not-found when neither has the Block', async () => {
    getTemplateForWizard.mockResolvedValue(withBlocks('b1'))
    await expect(blockLoader(blockArgs(parent('b1')))).rejects.toMatchObject({
      isNotFound: true,
    })
  })

  it('throws not-found when the fresh Template is missing', async () => {
    getTemplateForWizard.mockResolvedValue(null)
    await expect(blockLoader(blockArgs(parent()))).rejects.toMatchObject({
      isNotFound: true,
    })
  })
})

describe('blocks index loader', () => {
  it('redirects to the first Block of the fresh data', async () => {
    getTemplateForWizard.mockResolvedValue(withBlocks('n1', 'n2'))
    await expect(indexLoader(idxArgs(parent('old')))).rejects.toMatchObject({
      options: { params: { templateId: 't1', blockId: 'n1' } },
    })
  })

  it('stays on the empty step when the fresh data has no Blocks', async () => {
    getTemplateForWizard.mockResolvedValue(withBlocks())
    await expect(indexLoader(idxArgs(parent()))).resolves.toBeUndefined()
  })

  it('falls back to the parent data when the fetch finds no Template', async () => {
    getTemplateForWizard.mockResolvedValue(null)
    await expect(indexLoader(idxArgs(parent('p1')))).rejects.toMatchObject({
      options: { params: { blockId: 'p1' } },
    })
  })
})
