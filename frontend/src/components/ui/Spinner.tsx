const sizes = {
  sm: 'size-5',
  lg: 'size-8',
}

const tones = {
  light: 'border-white/40 border-t-white',
  turquoise: 'border-turquoise-200 border-t-turquoise-600',
}

// A round border with one solid side, rotated by animate-spin. It is hidden
// from screen readers because nearby text already says what is happening.
export default function Spinner({
  size = 'sm',
  tone = 'light',
}: {
  size?: keyof typeof sizes
  tone?: keyof typeof tones
}) {
  return (
    <span
      aria-hidden="true"
      className={`animate-spin rounded-full border-2 ${sizes[size]} ${tones[tone]}`}
    />
  )
}
