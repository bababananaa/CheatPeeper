import type { ComponentProps, ReactNode } from 'react'
import { Link } from 'react-router-dom'

// A router link that looks exactly like a primary button.
export default function PrimaryLink({
  children,
  className = '',
  ...props
}: Omit<ComponentProps<typeof Link>, 'children'> & { children: ReactNode }) {
  return (
    <Link
      {...props}
      className={`inline-flex h-12 items-center justify-center rounded-xl bg-turquoise-600 px-5 text-[17px] font-semibold text-white transition hover:brightness-95 active:scale-[0.98] ${className}`}
    >
      {children}
    </Link>
  )
}
