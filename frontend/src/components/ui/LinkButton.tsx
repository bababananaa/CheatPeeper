import type { ButtonHTMLAttributes } from 'react'

// A turquoise text action, like "Forgot password?" and "Resend code".
// Text size and weight come from the caller so it can sit in a label or footer.
export default function LinkButton({
  children,
  className = '',
  type = 'button',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type={type}
      className={`font-medium text-turquoise-700 hover:opacity-70 ${className}`}
      {...props}
    >
      {children}
    </button>
  )
}
