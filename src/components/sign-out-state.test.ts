import { describe, expect, it, vi } from 'vitest'
import {
  SIGN_OUT_ERROR_MESSAGE,
  createSignOutController,
  type SignOutView,
  reloadIfRestored,
} from './sign-out-state'

function setup(signOut: () => Promise<{ error?: unknown } | void>) {
  const navigate = vi.fn()
  const views: SignOutView[] = []
  const click = createSignOutController(signOut, navigate, (v) => views.push(v))
  return { navigate, views, click }
}

describe('createSignOutController', () => {
  it('calls signOut once, then navigates to /', async () => {
    const signOut = vi.fn().mockResolvedValue({ data: { success: true } })
    const { navigate, views, click } = setup(signOut)
    await click()
    expect(signOut).toHaveBeenCalledTimes(1)
    expect(navigate).toHaveBeenCalledExactlyOnceWith('/')
    expect(views.at(-1)).toEqual({ loading: true, message: null })
  })

  it('does not navigate before signOut resolves', async () => {
    let resolve!: () => void
    const signOut = vi.fn(() => new Promise<void>((r) => (resolve = r)))
    const { navigate, click } = setup(signOut)
    const pending = click()
    expect(navigate).not.toHaveBeenCalled()
    resolve()
    await pending
    expect(navigate).toHaveBeenCalledWith('/')
  })

  it('shows an error and stays on the page when signOut rejects', async () => {
    const { navigate, views, click } = setup(
      vi.fn().mockRejectedValue(new Error('boom')),
    )
    await click()
    expect(navigate).not.toHaveBeenCalled()
    expect(views.at(-1)).toEqual({
      loading: false,
      message: SIGN_OUT_ERROR_MESSAGE,
    })
    expect(JSON.stringify(views)).not.toContain('boom')
  })

  it('shows an error when signOut resolves with an error result', async () => {
    const { navigate, views, click } = setup(
      vi.fn().mockResolvedValue({ error: { message: 'secret detail' } }),
    )
    await click()
    expect(navigate).not.toHaveBeenCalled()
    expect(views.at(-1)).toEqual({
      loading: false,
      message: SIGN_OUT_ERROR_MESSAGE,
    })
    expect(JSON.stringify(views)).not.toContain('secret detail')
  })

  it('ignores repeat clicks while in flight', async () => {
    let resolve!: () => void
    const signOut = vi.fn(() => new Promise<void>((r) => (resolve = r)))
    const { click } = setup(signOut)
    const first = click()
    await click()
    resolve()
    await first
    expect(signOut).toHaveBeenCalledTimes(1)
  })

  it('allows a retry after a failure and clears the error', async () => {
    const signOut = vi
      .fn()
      .mockRejectedValueOnce(new Error('x'))
      .mockResolvedValueOnce({})
    const { navigate, views, click } = setup(signOut)
    await click()
    await click()
    expect(signOut).toHaveBeenCalledTimes(2)
    expect(navigate).toHaveBeenCalledExactlyOnceWith('/')
    expect(views.at(-1)?.message).toBeNull()
  })
})

describe('reloadIfRestored', () => {
  it('reloads when the page came from the back/forward cache', () => {
    const reload = vi.fn()
    reloadIfRestored({ persisted: true }, reload)
    expect(reload).toHaveBeenCalledOnce()
  })

  it('does nothing on a normal page load', () => {
    const reload = vi.fn()
    reloadIfRestored({ persisted: false }, reload)
    expect(reload).not.toHaveBeenCalled()
  })
})
