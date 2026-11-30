import type { ReactNode } from 'react'
import Card from './Card.tsx'

export default function EmptyState({
  title,
  message,
  action,
}: {
  title: string
  message: string
  action?: ReactNode
}) {
  return (
    <Card className="p-8 text-center">
      <h2 className="text-[20px] font-semibold text-black">{title}</h2>
      <p className="mx-auto mt-2 max-w-md text-[15px] leading-relaxed text-neutral-500">{message}</p>
      {action && <div className="mt-5 flex justify-center">{action}</div>}
    </Card>
  )
}
