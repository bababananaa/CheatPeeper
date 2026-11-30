// Helpers for moving between the browser's local datetime-local inputs and the
// UTC ISO strings the backend expects.

export function toDateTimeLocal(iso: string): string {
  const date = new Date(iso)
  const offset = date.getTimezoneOffset() * 60_000
  return new Date(date.getTime() - offset).toISOString().slice(0, 16)
}

export function fromDateTimeLocal(value: string): string {
  return new Date(value).toISOString()
}

export function formatExamWindow(startsAt: string, endsAt: string): string {
  const options: Intl.DateTimeFormatOptions = { dateStyle: 'medium', timeStyle: 'short' }
  return `${new Date(startsAt).toLocaleString(undefined, options)} – ${new Date(endsAt).toLocaleString(undefined, options)}`
}
