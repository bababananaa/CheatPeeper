import type { ReactNode } from 'react'
import Card from './Card.tsx'

// The centered gradient page used by login, signup, verification, and the
// simple role landing pages. Keeping it here makes every auth screen match.
export default function AuthLayout({
  title,
  subtitle,
  children,
}: {
  title: string
  subtitle: string
  children: ReactNode
}) {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-linear-to-br from-white via-turquoise-50 to-turquoise-100 px-5 py-12">
      <Card className="w-full max-w-sm animate-fade-in p-8">
        <header className="mb-8 text-center">
          <h1 className="text-[34px] font-bold tracking-tight text-black">{title}</h1>
          <p className="mt-1 text-[15px] text-neutral-500">{subtitle}</p>
        </header>
        {children}
      </Card>
    </main>
  )
}
