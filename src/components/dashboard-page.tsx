import type { DashboardData } from '../server/auth/dashboard'

const focus =
  'focus-visible:outline-3 focus-visible:outline-offset-4 focus-visible:outline-link'

/**
 * The signed-in dashboard. Receives only the loader's allowed fields ({ firstName }).
 * Minimal by design (Q-dashboard): greeting plus a Sign out button. The button's
 * behavior lands in dashboard-home task 03.
 */
export function DashboardPage({ firstName }: DashboardData) {
  return (
    <main className="bg-cream text-ink font-body flex min-h-screen items-center justify-center px-5 py-10 text-[17px] leading-[1.55]">
      <div className="rounded-panel flex w-full max-w-[440px] flex-col items-start gap-6 bg-white px-7 py-8 shadow-[0_8px_0_var(--color-pink-edge)]">
        <h1 className="font-display text-[36px] font-bold leading-[1.05] tracking-tight md:text-5xl">
          {firstName ? `Hi, ${firstName}` : 'Hi there'}
        </h1>
        <button
          type="button"
          className={`text-ink bg-pink-button min-h-[52px] cursor-pointer rounded-full border-0 px-8 text-lg font-bold shadow-[0_5px_0_var(--color-pink-400),inset_0_0_0_1.5px_#3B2433] transition-[transform,box-shadow] duration-200 hover:-translate-y-0.5 active:translate-y-[3px] ${focus}`}
        >
          Sign out
        </button>
      </div>
    </main>
  )
}
