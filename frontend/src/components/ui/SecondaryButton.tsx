import type { ButtonHTMLAttributes } from 'react'

// A quieter action next to the turquoise primary button: New question, Cancel,
// Assign student, and similar controls.
export default function SecondaryButton({ children, className = '', ...props }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      {...props}
      className={`inline-flex h-11 items-center justify-center rounded-xl bg-white px-4 text-[15px] font-semibold text-turquoise-700 ring-1 ring-turquoise-200 transition hover:bg-turquoise-50 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-70 ${className}`}
    >
      {children}
    </button>
  )
}
