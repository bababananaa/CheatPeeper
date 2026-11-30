import type { ReactNode } from 'react'

const tones = {
  neutral: 'bg-neutral-100 text-neutral-600',
  info: 'bg-turquoise-50 text-turquoise-700',
  success: 'bg-emerald-50 text-emerald-700',
  warning: 'bg-amber-50 text-amber-700',
  error: 'bg-red-50 text-red-600',
}

// Small rounded label for exam status and gaze state.
export default function StatusBadge({
  tone = 'neutral',
  children,
}: {
  tone?: keyof typeof tones
  children: ReactNode
}) {
  return (
    <span className={`inline-flex rounded-full px-3 py-1 text-[13px] font-medium ${tones[tone]}`}>
      {children}
    </span>
  )
}
