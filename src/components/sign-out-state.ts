export const SIGN_OUT_ERROR_MESSAGE =
  "We couldn't sign you out. Please try again."
export const SIGN_OUT_IDLE_LABEL = 'Sign out'
export const SIGN_OUT_LOADING_LABEL = 'Signing out…'

export type SignOut = () => Promise<{ error?: unknown } | void>

export type SignOutView = {
  loading: boolean
  message: string | null
}

/**
 * Sign out click logic, kept free of React so it can be unit tested.
 * Calls signOut once, then navigates to `/`. On failure the User stays on the
 * page with a short fixed message (nothing from the error is rendered).
 * Repeat clicks while a request is in flight are ignored.
 */
export function createSignOutController(
  signOut: SignOut,
  navigate: (to: string) => void,
  onChange: (view: SignOutView) => void,
) {
  let loading = false
  const emit = (message: string | null) => onChange({ loading, message })

  return async function start(): Promise<void> {
    if (loading) return
    loading = true
    emit(null)
    try {
      const result = await signOut()
      if (result && result.error) {
        loading = false
        emit(SIGN_OUT_ERROR_MESSAGE)
        return
      }
    } catch {
      loading = false
      emit(SIGN_OUT_ERROR_MESSAGE)
      return
    }
    // Stay in loading while the browser navigates away.
    navigate('/')
  }
}

/**
 * A dashboard restored from the back/forward cache never re-runs the server
 * guard, so reload it: the guard then redirects a signed-out User to /sign-in.
 */
export function reloadIfRestored(
  event: { persisted: boolean },
  reload: () => void,
) {
  if (event.persisted) reload()
}
