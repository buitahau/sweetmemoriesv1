import { createFileRoute } from '@tanstack/react-router'

function AdminIndex() {
  return (
    <main className="p-8">
      <h1 className="text-2xl font-semibold">Admin</h1>
    </main>
  )
}

export const Route = createFileRoute('/admin/')({
  component: AdminIndex,
})
