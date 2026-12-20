import { z } from 'zod'
import { emailSchema, sanitizePlainText } from './validation.ts'

export const PUBLIC_REQUEST_TYPES = ['demo', 'contact', 'sales'] as const
export const INSTITUTION_TYPE_OPTIONS = [
  'school',
  'college',
  'university',
  'training_institute',
  'academy',
  'other',
] as const
export const DATA_REQUEST_TYPES = ['deletion', 'correction', 'export', 'access'] as const

export const demoRequestSchema = z.object({
  request_type: z.enum(PUBLIC_REQUEST_TYPES).default('demo'),
  full_name: z.string().trim().min(2, 'Please enter your full name.').max(120),
  email: emailSchema,
  phone: z.string().trim().max(40).optional().nullable(),
  institution_name: z.string().trim().max(160).optional().nullable(),
  institution_type: z.enum(INSTITUTION_TYPE_OPTIONS).optional().nullable(),
  country: z.string().trim().max(80).optional().nullable(),
  estimated_students: z
    .union([z.number().int().min(0).max(10_000_000), z.null()])
    .optional(),
  message: z.string().trim().max(2500).optional().nullable(),
})

export const dataDeletionRequestSchema = z.object({
  request_type: z.enum(DATA_REQUEST_TYPES).default('deletion'),
  full_name: z.string().trim().min(2, 'Please enter your full name.').max(120),
  email: emailSchema,
  institution_name: z.string().trim().max(160).optional().nullable(),
  role_description: z.string().trim().max(120).optional().nullable(),
  details: z
    .string()
    .trim()
    .min(10, 'Please describe your request in at least 10 characters.')
    .max(3000),
})

export const unsubscribeSchema = z.object({
  email: emailSchema,
  reason: z.string().trim().max(500).optional().nullable(),
})

export function sanitizeDemoRequest(input: z.infer<typeof demoRequestSchema>) {
  return {
    request_type: input.request_type,
    full_name: sanitizePlainText(input.full_name),
    email: input.email.trim().toLowerCase(),
    phone: input.phone ? sanitizePlainText(input.phone) : null,
    institution_name: input.institution_name ? sanitizePlainText(input.institution_name) : null,
    institution_type: input.institution_type ?? null,
    country: input.country ? sanitizePlainText(input.country) : null,
    estimated_students: input.estimated_students ?? null,
    message: input.message ? sanitizePlainText(input.message) : null,
  }
}

export function sanitizeDataRequest(input: z.infer<typeof dataDeletionRequestSchema>) {
  return {
    request_type: input.request_type,
    full_name: sanitizePlainText(input.full_name),
    email: input.email.trim().toLowerCase(),
    institution_name: input.institution_name ? sanitizePlainText(input.institution_name) : null,
    role_description: input.role_description ? sanitizePlainText(input.role_description) : null,
    details: sanitizePlainText(input.details),
  }
}

export function generateDataRequestRef(): string {
  const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, '')
  const random = Math.random().toString(36).slice(2, 8).toUpperCase()
  return `DSR-${stamp}-${random}`
}

export type PublicSubscriptionPlan = {
  id: string
  code: string
  name: string
  description: string | null
  currency_code: string
  monthly_price_minor: number
  quarterly_price_minor: number
  annual_price_minor: number
  max_students: number
  max_staff: number
  storage_limit_gb: number
  live_minutes_monthly: number
  support_level: string
  trial_days: number
  features: string[]
}

export type PublicDemoRequestRecord = {
  id: string
  request_type: string
  full_name: string
  email: string
  phone: string | null
  institution_name: string | null
  institution_type: string | null
  country: string | null
  estimated_students: number | null
  message: string | null
  status: string
  internal_notes: string | null
  created_at: string
}

export type DataDeletionRequestRecord = {
  id: string
  reference_code: string
  request_type: string
  full_name: string
  email: string
  institution_name: string | null
  role_description: string | null
  details: string
  status: string
  notes: string | null
  created_at: string
}
