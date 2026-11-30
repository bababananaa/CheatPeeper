import type { HTMLAttributes } from 'react'

// The white surface used by every screen. Padding is left to each caller so
// small cards and full auth cards can share the same border/shadow treatment.
export default function Card({ children, className = '', ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      {...props}
      className={`rounded-3xl bg-white shadow-xl ring-1 shadow-turquoise-700/10 ring-black/5 ${className}`}
    >
      {children}
    </div>
  )
}
