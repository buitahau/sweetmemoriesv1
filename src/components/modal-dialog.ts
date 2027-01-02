import { useEffect } from 'react'
import type { RefObject } from 'react'

export const focus =
  'focus-visible:outline-3 focus-visible:outline-offset-4 focus-visible:outline-link'
export const button = `text-ink inline-flex min-h-[44px] items-center rounded-full px-6 font-bold disabled:opacity-50 ${focus}`

/** Opens the native dialog as a modal on mount (jsdom has no showModal, so it falls back to `open`). */
export function useModalDialog(ref: RefObject<HTMLDialogElement | null>) {
  useEffect(() => {
    const d = ref.current
    if (!d || d.open) return
    if (typeof d.showModal === 'function') d.showModal()
    else d.setAttribute('open', '')
  }, [ref])
}
