import { useCallback, useRef, useState } from 'react'
import { authClient } from '../lib/auth-client'
import type { DashboardData } from '../server/auth/dashboard'
import {
  SIGN_OUT_IDLE_LABEL,
  SIGN_OUT_LOADING_LABEL,
  createSignOutController,
  type SignOut,
  type SignOutView,
} from './sign-out-state'

const focus =
  'focus-visible:outline-3 focus-visible:outline-offset-4 focus-visible:outline-link'

/**
 * The signed-in dashboard. Receives only the loader's allowed fields ({ firstName }).
 * Minimal by design (Q-dashboard): greeting plus a Sign out button that calls the
 * Better Auth client `signOut()` and then goes to `/` (Q-signout).
 */
// Module-level so the reference is stable (Better Auth's client is a Proxy).
const defaultSignOut: SignOut = () => authClient.signOut()
const defaultNavigate = (to: string) => window.location.assign(to)

export function DashboardPage({
  firstName,
  signOut = defaultSignOut,
  navigate = defaultNavigate,
}: DashboardData & {
  signOut?: SignOut
  navigate?: (to: string) => void
}) {
  const [view, setView] = useState<SignOutView>({
    loading: false,
    message: null,
  })
  const controller = useRef<ReturnType<typeof createSignOutController> | null>(
    null,
  )
  const onClick = useCallback(() => {
    controller.current ??= createSignOutController(signOut, navigate, setView)
    void controller.current()
  }, [signOut, navigate])

  return (
    <main className="bg-cream text-ink font-body flex min-h-screen items-center justify-center px-5 py-10 text-[17px] leading-[1.55]">
      <div className="rounded-panel flex w-full max-w-[440px] flex-col items-start gap-6 bg-white px-7 py-8 shadow-[0_8px_0_var(--color-pink-edge)]">
        <h1 className="font-display text-[36px] font-bold leading-[1.05] tracking-tight md:text-5xl">
          {firstName ? `Hi, ${firstName}` : 'Hi there'}
        </h1>
        <button
          type="button"
          aria-busy={view.loading}
          disabled={view.loading}
          onClick={onClick}
          className={`text-ink bg-pink-button min-h-[52px] cursor-pointer rounded-full border-0 px-8 text-lg font-bold shadow-[0_5px_0_var(--color-pink-400),inset_0_0_0_1.5px_#3B2433] transition-[transform,box-shadow] duration-200 disabled:cursor-wait disabled:opacity-80 hover:-translate-y-0.5 active:translate-y-[3px] ${focus}`}
        >
          {view.loading ? SIGN_OUT_LOADING_LABEL : SIGN_OUT_IDLE_LABEL}
        </button>
        <div
          role="status"
          aria-live="polite"
          className="text-ink-soft min-h-[21px] text-sm"
        >
          {view.message}
        </div>
      </div>
    </main>
  )
}
