import { z } from 'zod'

export const uuidSchema = z.string().uuid('Invalid identifier format')

export const dateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD')
  .refine((value: string) => {
    const parsed = Date.parse(`${value}T00:00:00Z`)
    return !Number.isNaN(parsed) && new Date(parsed).toISOString().slice(0, 10) === value
  }, 'Invalid calendar date')

export const timeSchema = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/, 'Invalid time format (HH:MM)')

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .email('Invalid email address')
  .max(254)

export function sanitizePlainText(input: string): string {
  return input
    .replace(/<[^>]*>?/g, '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim()
}

export function cleanTextField(
  form: FormData,
  key: string,
  maxLength: number,
  required = false
): string | null | undefined {
  const raw = form.get(key)
  if (typeof raw !== 'string') return required ? undefined : null
  const sanitized = sanitizePlainText(raw)
  if (required && !sanitized) return undefined
  if (sanitized.length > maxLength) return undefined
  return sanitized || null
}

export function parsePaisa(raw: FormDataEntryValue | null, allowZero = false): number | null {
  if (typeof raw !== 'string') return null
  const trimmed = raw.trim()
  if (!trimmed && allowZero) return 0
  if (!/^(?:0|[1-9]\d{0,9})(?:\.\d{1,2})?$/.test(trimmed)) return null
  const [whole, fraction = ''] = trimmed.split('.')
  const amount = Number(whole) * 100 + Number(fraction.padEnd(2, '0'))
  if (!allowZero && amount <= 0) return null
  return amount <= 100_000_000_000 ? amount : null
}

export function parseCsvLine(line: string): string[] {
  const result: string[] = []
  let current = ''
  let inQuotes = false
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"'
        i++
      } else {
        inQuotes = !inQuotes
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim())
      current = ''
    } else {
      current += ch
    }
  }
  result.push(current.trim())
  return result
}
