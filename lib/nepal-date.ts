const institutionTimeZone = 'Asia/Kathmandu'

export function nepalDateKey(date: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: institutionTimeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date)
  const values = Object.fromEntries(parts.map(part => [part.type, part.value]))
  return `${values.year}-${values.month}-${values.day}`
}

export function nepalYearMonth(date: Date): { year: number; month: number } {
  const parts = new Intl.DateTimeFormat('en', {
    timeZone: institutionTimeZone,
    year: 'numeric',
    month: 'numeric',
  }).formatToParts(date)
  const values = Object.fromEntries(parts.map(part => [part.type, part.value]))
  return { year: Number(values.year), month: Number(values.month) - 1 }
}
