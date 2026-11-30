import type { ReactNode } from 'react'

const tones = {
  error: 'bg-red-50 text-red-600',
  success: 'bg-emerald-50 text-emerald-700',
  info: 'bg-turquoise-50 text-turquoise-700',
}

// Messages use the same rounded box as the login page. Errors are announced as
// alerts; success and info messages are announced as status updates.
export default function Alert({
  children,
  tone = 'error',
  role,
  className = '',
}: {
  children: ReactNode
  tone?: keyof typeof tones
  role?: 'alert' | 'status'
  className?: string
}) {
  return (
    <p
      role={role ?? (tone === 'error' ? 'alert' : 'status')}
      className={`rounded-xl px-4 py-3 text-[15px] ${tones[tone]} ${className}`}
    >
      {children}
    </p>
  )
}
