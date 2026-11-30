import type { InputHTMLAttributes, ReactNode } from 'react'

// The iOS-style input from the login page, now shared by every form.
const inputClasses =
  'h-12 w-full rounded-xl bg-neutral-100 px-4 text-[17px] text-black placeholder:text-neutral-400 ' +
  'outline-none transition focus:bg-white focus:ring-2 focus:ring-turquoise-400'

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, 'id'> & {
  id: string
  label: string
  labelAction?: ReactNode
  trailing?: ReactNode
}

export default function TextField({ id, label, labelAction, trailing, className = '', ...inputProps }: Props) {
  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between">
        <label htmlFor={id} className="block text-[13px] font-medium text-neutral-500">
          {label}
        </label>
        {labelAction}
      </div>
      <div className="relative">
        <input
          id={id}
          {...inputProps}
          className={`${inputClasses} ${trailing ? 'pr-20' : ''} ${className}`}
        />
        {trailing}
      </div>
    </div>
  )
}
