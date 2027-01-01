import {
  Outlet,
  createFileRoute,
  notFound,
  redirect,
} from '@tanstack/react-router'
import { getAdminAccess } from '../server/auth/admin.fn'

export const Route = createFileRoute('/admin')({
  head: () => ({
    meta: [
      { title: 'Admin | SweetMemories' },
      { name: 'robots', content: 'noindex' },
    ],
  }),
  // Server-guarded for every /admin/* child: anonymous goes to sign-in, a signed-in
  // non-admin sees the not-found page so the surface is not revealed (ADR 0010).
  beforeLoad: async () => {
    const access = await getAdminAccess()
    if (access === 'anonymous') throw redirect({ to: '/sign-in' })
    if (access !== 'admin') throw notFound()
  },
  component: Outlet,
})
