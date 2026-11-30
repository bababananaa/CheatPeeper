import type { ButtonHTMLAttributes } from 'react'
import Spinner from './Spinner.tsx'

// The full-width turquoise button from the login page, with built-in loading
// state so every screen disables double-submits the same way.
export default function PrimaryButton({
  children,
  loading = false,
  loadingText,
  disabled,
  className = '',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  loading?: boolean
  loadingText?: string
}) {
  return (
    <button
      {...props}
      disabled={disabled || loading}
      className={`flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-turquoise-600 text-[17px] font-semibold text-white transition hover:brightness-95 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-70 ${className}`}
    >
      {loading && <Spinner />}
      {loading ? (loadingText ?? children) : children}
    </button>
  )
}
