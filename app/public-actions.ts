'use server'

import { revalidatePath } from 'next/cache'
import { createSupabaseServerClient } from '@/lib/supabase/server'
import { createSupabaseAdminClient } from '@/lib/supabase/admin'
import { checkRateLimit } from '@/lib/rate-limit'
import { getRequestIp } from '@/lib/audit'
import { sanitizePlainText, uuidSchema } from '@/lib/validation'
import {
  dataDeletionRequestSchema,
  demoRequestSchema,
  generateDataRequestRef,
  sanitizeDataRequest,
  sanitizeDemoRequest,
  unsubscribeSchema,
} from '@/lib/public-requests'

export type PublicActionResult = {
  ok: boolean
  message: string
  referenceCode?: string
}

function isMissingRelation(err: { code?: string; message?: string } | null | undefined): boolean {
  if (!err) return false
  return err.code === '42P01' || Boolean(err.message?.toLowerCase().includes('does not exist'))
}

async function requireSuperAdminSession() {
  const supabase = await createSupabaseServerClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { ok: false as const, error: 'Authentication required.' }

  const { data: membership } = await supabase
    .from('institution_memberships')
    .select('institution_id, role')
    .eq('user_id', user.id)
    .eq('active', true)
    .eq('role', 'super_admin')
    .limit(1)
    .maybeSingle()

  if (!membership) return { ok: false as const, error: 'Super Admin access required.' }
  return { ok: true as const, supabase, user }
}

export async function submitDemoOrContactRequest(form: FormData): Promise<PublicActionResult> {
  const ip = (await getRequestIp()) ?? 'unknown'
  const rl = checkRateLimit(`public-demo:${ip}`, 8, 10 * 60_000)
  if (!rl.allowed) {
    return { ok: false, message: 'Too many requests. Please wait a few minutes and try again.' }
  }

  // Honeypot anti-spam field
  if (String(form.get('website_url') ?? '').trim().length > 0) {
    return { ok: true, message: 'Thank you. Your inquiry has been received.' }
  }

  const rawStudents = String(form.get('estimated_students') ?? '').trim()
  const parsedStudents = rawStudents ? Number(rawStudents) : null
  const rawType = String(form.get('institution_type') ?? '').trim()

  const parsed = demoRequestSchema.safeParse({
    request_type: String(form.get('request_type') ?? 'demo').trim() || 'demo',
    full_name: String(form.get('full_name') ?? ''),
    email: String(form.get('email') ?? ''),
    phone: String(form.get('phone') ?? '') || null,
    institution_name: String(form.get('institution_name') ?? '') || null,
    institution_type: rawType || null,
    country: String(form.get('country') ?? '') || null,
    estimated_students:
      parsedStudents !== null && Number.isFinite(parsedStudents) ? Math.floor(parsedStudents) : null,
    message: String(form.get('message') ?? '') || null,
  })

  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message || 'Please check the required fields and try again.',
    }
  }

  const clean = sanitizeDemoRequest(parsed.data)
  const admin = createSupabaseAdminClient()
  const client = admin ?? (await createSupabaseServerClient())

  const { error } = await client.from('public_demo_requests').insert({
    ...clean,
    status: 'new',
  })

  if (error) {
    if (isMissingRelation(error)) {
      return {
        ok: false,
        message:
          'Demo intake storage is not yet active on this environment. Please contact us directly at hello@scopeos.com.np.',
      }
    }
    return { ok: false, message: 'We could not record your inquiry right now. Please try again.' }
  }

  return {
    ok: true,
    message: 'Inquiry received. The ScopeOS team will review your request and follow up by email.',
  }
}

export async function submitDataDeletionRequest(form: FormData): Promise<PublicActionResult> {
  const ip = (await getRequestIp()) ?? 'unknown'
  const rl = checkRateLimit(`data-req:${ip}`, 6, 10 * 60_000)
  if (!rl.allowed) {
    return { ok: false, message: 'Too many requests. Please wait a few minutes and try again.' }
  }

  if (String(form.get('website_url') ?? '').trim().length > 0) {
    return { ok: true, message: 'Your data request has been logged for review.' }
  }

  const parsed = dataDeletionRequestSchema.safeParse({
    request_type: String(form.get('request_type') ?? 'deletion').trim() || 'deletion',
    full_name: String(form.get('full_name') ?? ''),
    email: String(form.get('email') ?? ''),
    institution_name: String(form.get('institution_name') ?? '') || null,
    role_description: String(form.get('role_description') ?? '') || null,
    details: String(form.get('details') ?? ''),
  })

  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues[0]?.message || 'Please complete all required fields.',
    }
  }

  const clean = sanitizeDataRequest(parsed.data)
  const referenceCode = generateDataRequestRef()
  const admin = createSupabaseAdminClient()
  const client = admin ?? (await createSupabaseServerClient())

  const { error } = await client.from('data_deletion_requests').insert({
    ...clean,
    reference_code: referenceCode,
    status: 'received',
  })

  if (error) {
    if (isMissingRelation(error)) {
      return {
        ok: false,
        message:
          'Automated data request storage is not yet active on this environment. Email privacy@scopeos.com.np with your request.',
      }
    }
    return { ok: false, message: 'Unable to record your data request right now. Please try again.' }
  }

  return {
    ok: true,
    referenceCode,
    message: `Request recorded (Reference: ${referenceCode}). Identity verification may be required before action.`,
  }
}

export async function submitEmailUnsubscribe(form: FormData): Promise<PublicActionResult> {
  const ip = (await getRequestIp()) ?? 'unknown'
  const rl = checkRateLimit(`unsub:${ip}`, 10, 10 * 60_000)
  if (!rl.allowed) {
    return { ok: false, message: 'Too many requests. Please try again shortly.' }
  }

  const parsed = unsubscribeSchema.safeParse({
    email: String(form.get('email') ?? ''),
    reason: String(form.get('reason') ?? '') || null,
  })

  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message || 'Please enter a valid email address.' }
  }

  const email = parsed.data.email.trim().toLowerCase()
  const reason = parsed.data.reason ? sanitizePlainText(parsed.data.reason) : null
  const admin = createSupabaseAdminClient()
  const client = admin ?? (await createSupabaseServerClient())

  const { error } = await client.from('email_unsubscribes').insert({
    email,
    reason,
  })

  if (error) {
    // Unique violation means already unsubscribed — return polite idempotent confirmation
    if (error.code === '23505') {
      return {
        ok: true,
        message: 'This email address is already unsubscribed from non-essential ScopeOS emails.',
      }
    }
    if (isMissingRelation(error)) {
      return {
        ok: false,
        message: 'Unsubscribe storage is not yet active. Please email privacy@scopeos.com.np to opt out.',
      }
    }
    return { ok: false, message: 'Unable to process unsubscribe right now. Please try again.' }
  }

  return {
    ok: true,
    message: 'Unsubscribed from optional ScopeOS communications. Essential account/security emails remain active.',
  }
}

export async function updateDemoRequestStatus(form: FormData): Promise<PublicActionResult> {
  const guard = await requireSuperAdminSession()
  if (!guard.ok) return { ok: false, message: guard.error }

  const id = String(form.get('id') ?? '')
  const status = String(form.get('status') ?? '')
  const notes = sanitizePlainText(String(form.get('internal_notes') ?? '')).slice(0, 1500) || null
  const allowed = new Set(['new', 'contacted', 'qualified', 'scheduled', 'closed', 'spam'])
  if (!uuidSchema.safeParse(id).success || !allowed.has(status)) {
    return { ok: false, message: 'Invalid inquiry identifier or status.' }
  }

  const { error } = await guard.supabase
    .from('public_demo_requests')
    .update({
      status,
      internal_notes: notes,
      handled_by: guard.user.id,
      updated_at: new Date().toISOString(),
    })
    .eq('id', id)

  if (error) return { ok: false, message: error.message || 'Unable to update inquiry.' }
  revalidatePath('/')
  return { ok: true, message: 'Inquiry status updated.' }
}

export async function updateDataRequestStatus(form: FormData): Promise<PublicActionResult> {
  const guard = await requireSuperAdminSession()
  if (!guard.ok) return { ok: false, message: guard.error }

  const id = String(form.get('id') ?? '')
  const status = String(form.get('status') ?? '')
  const notes = sanitizePlainText(String(form.get('notes') ?? '')).slice(0, 1500) || null
  const allowed = new Set([
    'received',
    'verifying_identity',
    'in_review',
    'completed',
    'denied_retention',
    'withdrawn',
  ])
  if (!uuidSchema.safeParse(id).success || !allowed.has(status)) {
    return { ok: false, message: 'Invalid request identifier or status.' }
  }

  const { error } = await guard.supabase
    .from('data_deletion_requests')
    .update({
      status,
      notes,
      handled_by: guard.user.id,
      updated_at: new Date().toISOString(),
    })
    .eq('id', id)

  if (error) return { ok: false, message: error.message || 'Unable to update data request.' }
  revalidatePath('/')
  return { ok: true, message: 'Data request updated.' }
}
