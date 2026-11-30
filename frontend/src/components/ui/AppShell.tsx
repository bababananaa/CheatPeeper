import type { ReactNode } from 'react'

// The wider page layout used once a user is inside the app. It keeps the same
// gradient as the auth screens but gives lists and forms more room.
export default function AppShell({ children }: { children: ReactNode }) {
  return (
    <main className="min-h-dvh bg-linear-to-br from-white via-turquoise-50 to-turquoise-100 px-4 py-8 sm:px-6 lg:px-8">
      <div className="mx-auto w-full max-w-4xl space-y-6">{children}</div>
    </main>
  )
}
