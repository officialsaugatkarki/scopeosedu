'use server'

import { revalidatePath } from 'next/cache'
import { getAuthorizedContext } from '@/lib/auth-context'
import { recordAuditLog } from '@/lib/audit'
import { cleanTextField, dateSchema, emailSchema, parsePaisa, uuidSchema } from '@/lib/validation'
import { createSupabaseAdminClient } from '@/lib/supabase/admin'
import { dispatchNotification } from '@/lib/notifications'
import {
  calculateContractFinalPriceMinor,
  determineReminderStage,
  type BillingCycle,
  type DiscountType,
  type PlatformInvoiceStatus,
} from '@/lib/platform-commercial'

export type PlatformInstitutionSummary = {
  id: string
  name: string
  slug: string | null
  institution_type?: string
  country?: string | null
  official_email?: string | null
  contact_phone?: string | null
  address?: string | null
  website?: string | null
  primary_contact_name?: string | null
  active: boolean
  lifecycle_status?: string
  subscription_tier: string
  suspended_reason: string | null
  trial_ends_at?: string | null
  created_at: string
  student_count: number
  teacher_count: number
  user_count: number
  admin_count: number
  timezone: string
  currency_code: string
}

export type SuperAdminOverviewData = {
  total_institutions: number
  active_institutions: number
  suspended_institutions: number
  total_users: number
  total_students: number
  total_teachers: number
  total_staff: number
  total_storage_bytes: number
  total_files: number
  total_audit_events: number
  recent_security_events: number
  institutions: PlatformInstitutionSummary[]
  recent_audit: {
    id: string
    institution_id: string
    module_name: string
    action_name: string
    summary: string
    created_at: string
  }[]
}

export type PlatformSettingsRecord = {
  id: string
  platform_name: string
  platform_domain: string
  default_timezone: string
  default_currency: string
  allow_public_registration: boolean
  student_fee_portal_enabled: boolean
  subscription_tiers: { tier: string; max_students: number; storage_gb: number }[]
  updated_at: string
}

export type SubscriptionPlanRecord = {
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
  recording_storage_gb: number
  support_level: string
  trial_days: number
  features: string[]
  is_custom: boolean
  active: boolean
}

export type InstitutionSubscriptionRecord = {
  id: string
  institution_id: string
  plan_id: string | null
  plan_name_snapshot: string
  billing_cycle: BillingCycle
  currency_code: string
  base_price_minor: number
  discount_type: DiscountType
  discount_value: number
  final_price_minor: number
  credit_balance_minor: number
  status: string
  starts_at: string
  expires_at: string | null
  trial_ends_at: string | null
  special_conditions: string | null
  auto_renew: boolean
  created_at: string
}

export type PlatformDiscountRecord = {
  id: string
  institution_id: string
  discount_kind: string
  amount_value: number
  currency_code: string | null
  is_permanent: boolean
  reason: string
  starts_on: string
  ends_on: string | null
  status: string
  created_at: string
}

export type PlatformInvoiceRecord = {
  id: string
  invoice_number: string
  institution_id: string
  subscription_id: string | null
  plan_name: string
  billing_period_start: string
  billing_period_end: string
  currency_code: string
  base_amount_minor: number
  discount_amount_minor: number
  credit_applied_minor: number
  tax_amount_minor: number
  total_amount_minor: number
  paid_amount_minor: number
  due_date: string
  status: PlatformInvoiceStatus
  notes: string | null
  issued_at: string | null
  created_at: string
}

export type PlatformPaymentRecord = {
  id: string
  invoice_id: string
  institution_id: string
  receipt_number: string
  amount_minor: number
  currency_code: string
  method: string
  reference: string | null
  verification_status: string
  notes: string | null
  recorded_at: string
}

export type PlatformBroadcastRecord = {
  id: string
  broadcast_type: string
  target_scope: string
  title: string
  body: string
  channels: string[]
  status: string
  recipient_count: number
  scheduled_for: string | null
  sent_at: string | null
  created_at: string
}

export type PlatformAdminAccount = {
  user_id: string
  institution_id: string
  institution_name: string
  role: string
  active: boolean
  full_name: string | null
  email: string | null
  last_login_at: string | null
  account_status: string
}

export type PlatformCommercialBundle = {
  plans: SubscriptionPlanRecord[]
  subscriptions: InstitutionSubscriptionRecord[]
  discounts: PlatformDiscountRecord[]
  invoices: PlatformInvoiceRecord[]
  payments: PlatformPaymentRecord[]
  broadcasts: PlatformBroadcastRecord[]
  admins: PlatformAdminAccount[]
  liveSessionsCount: number
  deliveryLogs: { id: string; event_type: string; channel: string; status: string; created_at: string; last_error: string | null }[]
  demoRequests?: import('@/lib/public-requests').PublicDemoRequestRecord[]
  dataRequests?: import('@/lib/public-requests').DataDeletionRequestRecord[]
  unsubscribedCount?: number
}

const validUuid = (v: string | null | undefined): v is string => Boolean(v && uuidSchema.safeParse(v).success)

function dbErr(err: { code?: string; message?: string } | null | undefined, fallback: string): string {
  if (!err) return fallback
  if (err.code === '42P01' || err.code === '42703' || err.code === 'PGRST204') {
    return `${fallback} Apply pending Supabase migration 202612200002 to enable this feature.`
  }
  if (err.code === '23505') return `${fallback} A record with that unique code/number already exists.`
  return err.message ? `${fallback} (${err.message.slice(0, 140)})` : fallback
}

// ============================================================================
// EXISTING PLATFORM PROVISIONING & STATUS (PRESERVED & ENHANCED)
// ============================================================================

export async function createPlatformInstitution(
  institutionId: string,
  form: FormData
): Promise<{ error?: string; message?: string; newInstitutionId?: string }> {
  const ctx = await getAuthorizedContext(institutionId, 'platform.institutions.manage')
  if (!ctx || ctx.role !== 'super_admin') {
    return { error: 'Platform Super Admin access is required.' }
  }

  const name = cleanTextField(form, 'name', 160, true)
  const slug = cleanTextField(form, 'slug', 80)
  const timezone = cleanTextField(form, 'timezone', 60) || 'UTC'
  const currency = (cleanTextField(form, 'currency', 3) || 'USD').toUpperCase()
  const tier = cleanTextField(form, 'tier', 30) || 'standard'
  const institutionType = cleanTextField(form, 'institutionType', 30) || 'college'
  const country = cleanTextField(form, 'country', 80)
  const officialEmail = cleanTextField(form, 'officialEmail', 254)
  const contactPhone = cleanTextField(form, 'contactPhone', 40)
  const address = cleanTextField(form, 'address', 400)
  const website = cleanTextField(form, 'website', 240)
  const primaryContactName = cleanTextField(form, 'primaryContactName', 120)
  const lifecycleStatus = cleanTextField(form, 'lifecycleStatus', 20) || 'active'

  if (!name || !/^[A-Z]{3}$/.test(currency)) {
    return { error: 'Provide a valid institution name and 3-letter currency code.' }
  }
  if (officialEmail && !emailSchema.safeParse(officialEmail).success) {
    return { error: 'Invalid official institution email address.' }
  }

  const { data: newId, error } = await ctx.client.rpc('create_platform_institution', {
    p_name: name,
    p_slug: slug || null,
    p_timezone: timezone,
    p_currency: currency,
    p_tier: tier,
  })

  if (error || !newId) {
    return {
      error:
        error?.code === '23505'
          ? 'An institution with that slug already exists.'
          : error?.message || 'Could not provision institution.',
    }
  }

  // Enrich extended institution-independent profile fields (best effort if migration applied)
  const validTypes = ['school', 'college', 'university', 'training_institute', 'academy', 'other']
  const safeType = validTypes.includes(institutionType) ? institutionType : 'college'
  const safeLifecycle = ['trial', 'active'].includes(lifecycleStatus) ? lifecycleStatus : 'active'
  const trialEndsAt = safeLifecycle === 'trial' ? new Date(Date.now() + 14 * 86_400_000).toISOString() : null

  await ctx.client
    .from('institutions')
    .update({
      institution_type: safeType,
      country: country || null,
      official_email: officialEmail || null,
      contact_phone: contactPhone || null,
      address: address || null,
      website: website || null,
      primary_contact_name: primaryContactName || null,
      lifecycle_status: safeLifecycle,
      trial_ends_at: trialEndsAt,
      timezone,
      currency_code: currency,
    })
    .eq('id', String(newId))

  revalidatePath('/')
  return { newInstitutionId: String(newId), message: `Institution "${name}" provisioned successfully.` }
}

/**
 * Complete Guided 5-Step Onboarding: Institution -> Initial Admin -> Subscription Contract -> Invoice -> Delivery Status
 */
export async function onboardInstitutionComplete(
  callerInstitutionId: string,
  form: FormData
): Promise<{
  error?: string
  message?: string
  newInstitutionId?: string
  adminInviteStatus?: 'sent' | 'manual_required'
  invoiceNumber?: string | null
}> {
  const ctx = await getAuthorizedContext(callerInstitutionId, 'platform.institutions.manage')
  if (!ctx || ctx.role !== 'super_admin') {
    return { error: 'Platform Super Admin access is required.' }
  }

  // Step 1: Institution
  const instRes = await createPlatformInstitution(callerInstitutionId, form)
  if (instRes.error || !instRes.newInstitutionId) {
    return { error: instRes.error || 'Could not create institution.' }
  }
  const newInstId = instRes.newInstitutionId
  const instName = cleanTextField(form, 'name', 160, true) || 'Institution'
  const currency = (cleanTextField(form, 'currency', 3) || 'USD').toUpperCase()

  // Step 2: Subscription Contract Snapshot
  const planId = cleanTextField(form, 'planId', 36)
  const billingCycle = (cleanTextField(form, 'billingCycle', 20) || 'monthly') as BillingCycle
  const basePriceMinor = parsePaisa(form.get('basePrice'), true) ?? 0
  const discountType = (cleanTextField(form, 'discountType', 16) || 'none') as DiscountType
  const discountRaw = Number(form.get('discountValue') || 0)
  const discountValue = discountType === 'fixed' ? Math.round(discountRaw * 100) : discountRaw
  const trialDays = Math.max(0, Math.min(365, Number(form.get('trialDays') || 0)))
  const startsAt = cleanTextField(form, 'startsAt', 10) || new Date().toISOString().slice(0, 10)
  const expiresAt = cleanTextField(form, 'expiresAt', 10)
  const specialConditions = cleanTextField(form, 'specialConditions', 400)
  const isTrial = form.get('lifecycleStatus') === 'trial' || trialDays > 0

  const { discountMinor, finalMinor } = calculateContractFinalPriceMinor({
    basePriceMinor,
    discountType,
    discountValue,
  })

  let planName = cleanTextField(form, 'tier', 40) || 'Standard'
  if (validUuid(planId)) {
    const { data: plan } = await ctx.client.from('subscription_plans').select('name').eq('id', planId).maybeSingle()
    if (plan?.name) planName = plan.name
  }

  const trialEndsAt = trialDays > 0
    ? new Date(Date.parse(`${startsAt}T00:00:00Z`) + trialDays * 86_400_000).toISOString().slice(0, 10)
    : null

  const { data: subRow } = await ctx.client
    .from('institution_subscriptions')
    .insert({
      institution_id: newInstId,
      plan_id: validUuid(planId) ? planId : null,
      plan_name_snapshot: planName,
      billing_cycle: ['monthly', 'quarterly', 'annual', 'custom'].includes(billingCycle) ? billingCycle : 'monthly',
      currency_code: currency,
      base_price_minor: basePriceMinor,
      discount_type: discountType,
      discount_value: discountType === 'fixed' ? discountRaw : discountValue,
      final_price_minor: finalMinor,
      status: isTrial ? 'trial' : 'active',
      starts_at: startsAt,
      expires_at: expiresAt && dateSchema.safeParse(expiresAt).success ? expiresAt : null,
      trial_ends_at: trialEndsAt,
      special_conditions: specialConditions || null,
      created_by: ctx.userId,
    })
    .select('id')
    .maybeSingle()

  if (discountMinor > 0) {
    await ctx.client.from('platform_discounts').insert({
      institution_id: newInstId,
      subscription_id: subRow?.id ?? null,
      discount_kind: discountType,
      amount_value: discountRaw,
      currency_code: currency,
      is_permanent: false,
      reason: 'Onboarding negotiated discount',
      starts_on: startsAt,
      authorized_by: ctx.userId,
      status: 'active',
    })
  }

  // Generate initial billing invoice when paid & positive price
  let invoiceNumber: string | null = null
  if (!isTrial && finalMinor > 0) {
    const dueDate = new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10)
    const invNo = `SC-${new Date().toISOString().slice(0, 4)}-${crypto.randomUUID().replace(/-/g, '').slice(0, 6).toUpperCase()}`
    const periodEndDays = billingCycle === 'annual' ? 365 : billingCycle === 'quarterly' ? 90 : 30
    const periodEnd = new Date(Date.parse(`${startsAt}T00:00:00Z`) + periodEndDays * 86_400_000).toISOString().slice(0, 10)
    const { data: inv } = await ctx.client
      .from('platform_invoices')
      .insert({
        invoice_number: invNo,
        institution_id: newInstId,
        subscription_id: subRow?.id ?? null,
        plan_name: planName,
        billing_period_start: startsAt,
        billing_period_end: periodEnd,
        currency_code: currency,
        base_amount_minor: basePriceMinor,
        discount_amount_minor: discountMinor,
        tax_amount_minor: 0,
        total_amount_minor: finalMinor,
        paid_amount_minor: 0,
        due_date: dueDate,
        status: 'issued',
        issued_at: new Date().toISOString(),
        created_by: ctx.userId,
      })
      .select('invoice_number')
      .maybeSingle()
    if (inv?.invoice_number) invoiceNumber = inv.invoice_number
  }

  // Step 3: Initial Institution Administrator Invitation
  const adminEmail = cleanTextField(form, 'adminEmail', 254)?.toLowerCase()
  const adminFullName = cleanTextField(form, 'adminFullName', 150)
  const adminPhone = cleanTextField(form, 'adminPhone', 40)
  const adminDesignation = cleanTextField(form, 'adminDesignation', 80) || 'Institution Administrator'
  let adminInviteStatus: 'sent' | 'manual_required' = 'manual_required'

  if (adminEmail && emailSchema.safeParse(adminEmail).success && adminFullName) {
    const admin = createSupabaseAdminClient()
    if (admin) {
      const { data: invited, error: invErr } = await admin.auth.admin.inviteUserByEmail(adminEmail, {
        data: { full_name: adminFullName, designation: adminDesignation },
      })
      if (!invErr && invited.user) {
        await admin.from('institution_memberships').upsert(
          { institution_id: newInstId, user_id: invited.user.id, role: 'admin', active: true },
          { onConflict: 'institution_id,user_id' }
        )
        await admin.from('user_profiles').upsert(
          {
            user_id: invited.user.id,
            institution_id: newInstId,
            full_name: adminFullName,
            email: adminEmail,
            phone: adminPhone || null,
            account_status: 'active',
          },
          { onConflict: 'user_id' }
        )
        await ctx.client.from('staff_invitations').insert({
          institution_id: newInstId,
          email: adminEmail,
          full_name: adminFullName,
          phone: adminPhone || null,
          designation: adminDesignation,
          base_role: 'admin',
          invited_user_id: invited.user.id,
          status: 'sent',
          invited_by: ctx.userId,
        })
        adminInviteStatus = 'sent'
      }
    }
    if (adminInviteStatus === 'manual_required') {
      await ctx.client.from('staff_invitations').insert({
        institution_id: newInstId,
        email: adminEmail,
        full_name: adminFullName,
        phone: adminPhone || null,
        designation: adminDesignation,
        base_role: 'admin',
        status: 'pending',
        provider_message: 'Configure SUPABASE_SERVICE_ROLE_KEY to dispatch invitation email.',
        invited_by: ctx.userId,
      })
    }
  }

  await recordAuditLog(ctx.client, {
    institutionId: newInstId,
    actorUserId: ctx.userId,
    moduleName: 'Platform',
    actionName: 'INSTITUTION_ONBOARDED_COMPLETE',
    resourceType: 'institution',
    resourceId: newInstId,
    metadata: { planName, billingCycle, finalMinor, currency, adminInviteStatus, invoiceNumber },
    summary: `Onboarded "${instName}" with ${planName} (${billingCycle}) subscription`,
  })

  revalidatePath('/')
  return {
    newInstitutionId: newInstId,
    adminInviteStatus,
    invoiceNumber,
    message:
      adminInviteStatus === 'sent'
        ? `Provisioned "${instName}", assigned ${planName}, and emailed initial admin invitation.`
        : `Provisioned "${instName}" and assigned ${planName}. Initial admin invitation is queued (set SUPABASE_SERVICE_ROLE_KEY to dispatch emails).`,
  }
}

export async function updatePlatformInstitutionProfile(
  callerInstitutionId: string,
  targetInstitutionId: string,
  form: FormData
): Promise<{ error?: string }> {
  const ctx = await getAuthorizedContext(callerInstitutionId, 'platform.institutions.manage')
  if (!ctx || ctx.role !== 'super_admin' || !validUuid(targetInstitutionId)) {
    return { error: 'Platform Super Admin access is required.' }
  }

  const name = cleanTextField(form, 'name', 160, true)
  const institutionType = cleanTextField(form, 'institutionType', 30) || 'college'
  const country = cleanTextField(form, 'country', 80)
  const officialEmail = cleanTextField(form, 'officialEmail', 254)
  const contactPhone = cleanTextField(form, 'contactPhone', 40)
  const address = cleanTextField(form, 'address', 400)
  const website = cleanTextField(form, 'website', 240)
  const primaryContactName = cleanTextField(form, 'primaryContactName', 120)
  const timezone = cleanTextField(form, 'timezone', 60) || 'UTC'
  const currency = (cleanTextField(form, 'currency', 3) || 'USD').toUpperCase()
  const lifecycleStatus = cleanTextField(form, 'lifecycleStatus', 24) || 'active'

  if (!name || !/^[A-Z]{3}$/.test(currency)) {
    return { error: 'Provide a valid institution name and 3-letter currency code.' }
  }

  const { error } = await ctx.client
    .from('institutions')
    .update({
      name,
      institution_type: institutionType,
      country: country || null,
      official_email: officialEmail || null,
      contact_phone: contactPhone || null,
      address: address || null,
      website: website || null,
      primary_contact_name: primaryContactName || null,
      timezone,
      currency_code: currency,
      lifecycle_status: lifecycleStatus,
      active: ['active', 'trial'].includes(lifecycleStatus),
      ...(lifecycleStatus === 'archived' ? { archived_at: new Date().toISOString() } : {}),
    })
    .eq('id', targetInstitutionId)

  if (error) return { error: dbErr(error, 'Could not update institution profile.') }

  await recordAuditLog(ctx.client, {
    institutionId: targetInstitutionId,
    actorUserId: ctx.userId,
    moduleName: 'Platform',
    actionName: 'INSTITUTION_PROFILE_UPDATED',
    resourceType: 'institution',
    resourceId: targetInstitutionId,
    summary: `Updated profile for "${name}" (${lifecycleStatus})`,
  })

  revalidatePath('/')
  return {}
}

export async function setPlatformInstitutionStatus(
  callerInstitutionId: string,
  targetInstitutionId: string,
  active: boolean,
  reason?: string
): Promise<{ error?: string; message?: string }> {
  const ctx = await getAuthorizedContext(callerInstitutionId, 'platform.institutions.manage')
  if (!ctx || ctx.role !== 'super_admin' || !validUuid(targetInstitutionId)) {
    return { error: 'Platform Super Admin access is required.' }
  }

  const { error } = await ctx.client.rpc('set_platform_institution_status', {
    p_institution_id: targetInstitutionId,
    p_active: active,
    p_reason: reason?.trim() || null,
  })

  if (error) return { error: error.message || 'Could not update institution status.' }

  revalidatePath('/')
  return { message: active ? 'Institution reactivated.' : 'Institution suspended.' }
}

export async function provisionInitialCollegeAdmin(
  callerInstitutionId: string,
  form: FormData
): Promise<{ error?: string; message?: string }> {
  const ctx = await getAuthorizedContext(callerInstitutionId, 'platform.institutions.manage')
  if (!ctx || ctx.role !== 'super_admin') {
    return { error: 'Platform Super Admin access is required.' }
  }

  const targetInstitutionId = cleanTextField(form, 'targetInstitutionId', 36, true)
  const email = cleanTextField(form, 'email', 254, true)?.toLowerCase()
  const fullName = cleanTextField(form, 'fullName', 150, true)

  if (!validUuid(targetInstitutionId) || !email || !emailSchema.safeParse(email).success || !fullName) {
    return { error: 'Provide a valid institution, full name, and administrator email.' }
  }

  const admin = createSupabaseAdminClient()
  if (!admin) {
    return { error: 'Initial administrator email invitations require SUPABASE_SERVICE_ROLE_KEY in server environment variables.' }
  }

  const { data: invited, error: invErr } = await admin.auth.admin.inviteUserByEmail(email, {
    data: { full_name: fullName },
  })
  if (invErr || !invited.user) {
    return { error: invErr?.message || 'Could not invite administrator (address may already be registered).' }
  }

  const { error: memErr } = await admin.from('institution_memberships').upsert(
    { institution_id: targetInstitutionId, user_id: invited.user.id, role: 'admin', active: true },
    { onConflict: 'institution_id,user_id' }
  )
  if (memErr) return { error: 'Invitation sent, but could not assign Institution Admin role.' }

  await admin.from('user_profiles').upsert(
    {
      user_id: invited.user.id,
      institution_id: targetInstitutionId,
      full_name: fullName,
      email,
      account_status: 'active',
    },
    { onConflict: 'user_id' }
  )

  await recordAuditLog(ctx.client, {
    institutionId: targetInstitutionId,
    actorUserId: ctx.userId,
    moduleName: 'Platform',
    actionName: 'INITIAL_ADMIN_PROVISIONED',
    resourceType: 'institution_membership',
    resourceId: invited.user.id,
    metadata: { email, role: 'admin' },
    summary: `Provisioned Institution Admin (${email})`,
  })

  revalidatePath('/')
  return { message: `Invitation sent to ${email} as Institution Admin.` }
}

export async function setInstitutionAdminStatus(
  callerInstitutionId: string,
  targetInstitutionId: string,
  targetUserId: string,
  active: boolean
): Promise<{ error?: string }> {
  const ctx = await getAuthorizedContext(callerInstitutionId, 'platform.institutions.manage')
  if (!ctx || ctx.role !== 'super_admin' || !validUuid(targetInstitutionId) || !validUuid(targetUserId)) {
    return { error: 'Platform Super Admin access is required.' }
  }

  const admin = createSupabaseAdminClient()
  const db = admin ?? ctx.client

  const { data: targetMem } = await db
    .from('institution_memberships')
    .select('role')
    .eq('institution_id', targetInstitutionId)
    .eq('user_id', targetUserId)
    .maybeSingle()

  if (targetMem?.role === 'super_admin') {
    return { error: 'Protected Super Admin accounts cannot be suspended here.' }
  }

  const { error } = await db
    .from('institution_memberships')
    .update({ active })
    .eq('institution_id', targetInstitutionId)
    .eq('user_id', targetUserId)

  if (error) return { error: dbErr(error, 'Could not update administrator status.') }

  await recordAuditLog(ctx.client, {
    institutionId: targetInstitutionId,
    actorUserId: ctx.userId,
    moduleName: 'Platform',
    actionName: active ? 'INST_ADMIN_REACTIVATED' : 'INST_ADMIN_SUSPENDED',
    resourceType: 'institution_membership',
    resourceId: targetUserId,
    summary: `${active ? 'Reactivated' : 'Suspended'} institutional administrator ${targetUserId.slice(0, 8)}`,
  })

  revalidatePath('/')
  return {}
}

// ============================================================================
// COMMERCIAL: SUBSCRIPTION PLANS, CONTRACTS, DISCOUNTS, INVOICES & PAYMENTS
// ============================================================================

export async function saveSubscriptionPlan(
  callerInstitutionId: string,
  planId: string | null,
  form: FormData
): Promise<{ error?: string }> {
  const ctx = await getAuthorizedContext(callerInstitutionId, 'platform.settings.manage')
  if (!ctx || ctx.role !== 'super_admin') {
    return { error: 'Platform Super Admin access is required.' }
  }

  const code = cleanTextField(form, 'code', 32, true)?.toLowerCase()
  const name = cleanTextField(form, 'name', 100, true)
  const description = cleanTextField(form, 'description', 300)
  const currencyCode = (cleanTextField(form, 'currencyCode', 3) || 'USD').toUpperCase()
  const monthly = parsePaisa(form.get('monthlyPrice'), true) ?? 0
  const quarterly = parsePaisa(form.get('quarterlyPrice'), true) ?? 0
  const annual = parsePaisa(form.get('annualPrice'), true) ?? 0
  const maxStudents = Math.max(1, Number(form.get('maxStudents') || 500))
  const maxStaff = Math.max(1, Number(form.get('maxStaff') || 100))
  const storageLimitGb = Math.max(1, Number(form.get('storageLimitGb') || 50))
  const liveMinutesMonthly = Math.max(0, Number(form.get('liveMinutesMonthly') || 0))
  const recordingStorageGb = Math.max(0, Number(form.get('recordingStorageGb') || 0))
  const supportLevel = cleanTextField(form, 'supportLevel', 24) || 'standard'
  const trialDays = Math.max(0, Number(form.get('trialDays') || 14))
  const featuresRaw = cleanTextField(form, 'features', 600) || ''
  const features = featuresRaw.split(',').map(s => s.trim()).filter(Boolean)

  if (!code || !name || !/^[A-Z]{3}$/.test(currencyCode)) {
    return { error: 'Check plan code, name, and 3-letter currency code.' }
  }

  const payload = {
    code,
    name,
    description: description || null,
    currency_code: currencyCode,
    monthly_price_minor: monthly,
    quarterly_price_minor: quarterly,
    annual_price_minor: annual,
    max_students: maxStudents,
    max_staff: maxStaff,
    storage_limit_gb: storageLimitGb,
    live_minutes_monthly: liveMinutesMonthly,
    recording_storage_gb: recordingStorageGb,
    support_level: supportLevel,
    trial_days: trialDays,
    features,
    is_custom: form.get('isCustom') === 'on',
    active: form.get('active') !== 'off',
    updated_at: new Date().toISOString(),
  }

  const res = planId && validUuid(planId)
    ? await ctx.client.from('subscription_plans').update(payload).eq('id', planId).select('id').single()
    : await ctx.client.from('subscription_plans').insert(payload).select('id').single()

  if (res.error) return { error: dbErr(res.error, 'Could not save subscription plan.') }

  await recordAuditLog(ctx.client, {
    institutionId: callerInstitutionId,
    actorUserId: ctx.userId,
    moduleName: 'Platform',
    actionName: planId ? 'PLAN_UPDATED' : 'PLAN_CREATED',
    resourceType: 'subscription_plan',
    resourceId: res.data?.id ?? null,
    summary: `${planId ? 'Updated' : 'Created'} subscription plan "${name}" (existing contracts preserved)`,
  })

  revalidatePath('/')
  return {}
}

export async function assignInstitutionSubscription(
  callerInstitutionId: string,
  form: FormData
): Promise<{ error?: string }> {
  const ctx = await getAuthorizedContext(callerInstitutionId, 'platform.institutions.manage')
  if (!ctx || ctx.role !== 'super_admin') {
    return { error: 'Platform Super Admin access is required.' }
  }

  const targetInstitutionId = cleanTextField(form, 'institutionId', 36, true)
  const planId = cleanTextField(form, 'planId', 36)
  const planName = cleanTextField(form, 'planName', 80) || 'Custom Plan'
  const billingCycle = (cleanTextField(form, 'billingCycle', 20) || 'monthly') as BillingCycle
  const currencyCode = (cleanTextField(form, 'currencyCode', 3) || 'USD').toUpperCase()
  const basePriceMinor = parsePaisa(form.get('basePrice'), true) ?? 0
  const discountType = (cleanTextField(form, 'discountType', 16) || 'none') as DiscountType
  const discountRaw = Number(form.get('discountValue') || 0)
  const discountValue = discountType === 'fixed' ? Math.round(discountRaw * 100) : discountRaw
  const status = cleanTextField(form, 'status', 20) || 'active'
  const startsAt = cleanTextField(form, 'startsAt', 10) || new Date().toISOString().slice(0, 10)
  const expiresAt = cleanTextField(form, 'expiresAt', 10)
  const specialConditions = cleanTextField(form, 'specialConditions', 400)

  if (!validUuid(targetInstitutionId)) return { error: 'Select a valid institution.' }

  const { finalMinor } = calculateContractFinalPriceMinor({ basePriceMinor, discountType, discountValue })

  const { data: created, error } = await ctx.client
    .from('institution_subscriptions')
    .insert({
      institution_id: targetInstitutionId,
      plan_id: validUuid(planId) ? planId : null,
      plan_name_snapshot: planName,
      billing_cycle: billingCycle,
      currency_code: currencyCode,
      base_price_minor: basePriceMinor,
      discount_type: discountType,
      discount_value: discountRaw,
      final_price_minor: finalMinor,
      status,
      starts_at: startsAt,
      expires_at: expiresAt && dateSchema.safeParse(expiresAt).success ? expiresAt : null,
      special_conditions: specialConditions || null,
      created_by: ctx.userId,
    })
    .select('id')
    .single()

  if (error || !created) return { error: dbErr(error, 'Could not assign subscription.') }

  await ctx.client
    .from('institutions')
    .update({ subscription_tier: planName.toLowerCase(), lifecycle_status: status === 'trial' ? 'trial' : 'active' })
    .eq('id', targetInstitutionId)

  await recordAuditLog(ctx.client, {
    institutionId: targetInstitutionId,
    actorUserId: ctx.userId,
    moduleName: 'Platform',
    actionName: 'SUBSCRIPTION_ASSIGNED',
    resourceType: 'institution_subscription',
    resourceId: created.id,
    metadata: { planName, billingCycle, finalMinor, currencyCode, discountType, discountRaw },
    summary: `Assigned ${planName} (${billingCycle}) subscription contract`,
  })

  revalidatePath('/')
  return {}
}

export async function grantPlatformDiscount(
  callerInstitutionId: string,
  form: FormData
): Promise<{ error?: string }> {
  const ctx = await getAuthorizedContext(callerInstitutionId, 'platform.institutions.manage')
  if (!ctx || ctx.role !== 'super_admin') {
    return { error: 'Platform Super Admin access is required.' }
  }

  const targetInstitutionId = cleanTextField(form, 'institutionId', 36, true)
  const discountKind = cleanTextField(form, 'discountKind', 24, true) || 'percent'
  const amountValue = Number(form.get('amountValue') || 0)
  const currencyCode = (cleanTextField(form, 'currencyCode', 3) || 'USD').toUpperCase()
  const reason = cleanTextField(form, 'reason', 300, true)
  const startsOn = cleanTextField(form, 'startsOn', 10) || new Date().toISOString().slice(0, 10)
  const endsOn = cleanTextField(form, 'endsOn', 10)
  const isPermanent = form.get('isPermanent') === 'on'

  if (!validUuid(targetInstitutionId) || !reason || !Number.isFinite(amountValue) || amountValue <= 0) {
    return { error: 'Provide an institution, discount value, and reason.' }
  }

  const { data, error } = await ctx.client
    .from('platform_discounts')
    .insert({
      institution_id: targetInstitutionId,
      discount_kind: discountKind,
      amount_value: amountValue,
      currency_code: currencyCode,
      is_permanent: isPermanent,
      reason,
      starts_on: startsOn,
      ends_on: !isPermanent && endsOn && dateSchema.safeParse(endsOn).success ? endsOn : null,
      authorized_by: ctx.userId,
      status: 'active',
    })
    .select('id')
    .single()

  if (error || !data) return { error: dbErr(error, 'Could not grant discount.') }

  await recordAuditLog(ctx.client, {
    institutionId: targetInstitutionId,
    actorUserId: ctx.userId,
    moduleName: 'Platform',
    actionName: 'PLATFORM_DISCOUNT_GRANTED',
    resourceType: 'platform_discount',
    resourceId: data.id,
    metadata: { discountKind, amountValue, isPermanent, reason },
    summary: `Granted ${discountKind} (${amountValue}) discount: ${reason}`,
  })

  revalidatePath('/')
  return {}
}

export async function generatePlatformInvoice(
  callerInstitutionId: string,
  form: FormData
): Promise<{ error?: string; invoiceNumber?: string }> {
  const ctx = await getAuthorizedContext(callerInstitutionId, 'platform.institutions.manage')
  if (!ctx || ctx.role !== 'super_admin') {
    return { error: 'Platform Super Admin access is required.' }
  }

  const targetInstitutionId = cleanTextField(form, 'institutionId', 36, true)
  const planName = cleanTextField(form, 'planName', 100, true) || 'Subscription'
  const periodStart = cleanTextField(form, 'periodStart', 10, true)
  const periodEnd = cleanTextField(form, 'periodEnd', 10, true)
  const dueDate = cleanTextField(form, 'dueDate', 10, true)
  const currencyCode = (cleanTextField(form, 'currencyCode', 3) || 'USD').toUpperCase()
  const baseMinor = parsePaisa(form.get('baseAmount'), false)
  const discountMinor = parsePaisa(form.get('discountAmount'), true) ?? 0
  const taxMinor = parsePaisa(form.get('taxAmount'), true) ?? 0
  const notes = cleanTextField(form, 'notes', 400)

  if (!validUuid(targetInstitutionId) || !periodStart || !periodEnd || !dueDate || baseMinor === null) {
    return { error: 'Complete all required invoice fields with valid amounts and dates.' }
  }

  const totalMinor = Math.max(0, baseMinor - discountMinor + taxMinor)
  const invoiceNumber = `SC-${new Date().toISOString().slice(0, 4)}-${crypto.randomUUID().replace(/-/g, '').slice(0, 6).toUpperCase()}`

  const { data, error } = await ctx.client
    .from('platform_invoices')
    .insert({
      invoice_number: invoiceNumber,
      institution_id: targetInstitutionId,
      plan_name: planName,
      billing_period_start: periodStart,
      billing_period_end: periodEnd,
      currency_code: currencyCode,
      base_amount_minor: baseMinor,
      discount_amount_minor: discountMinor,
      tax_amount_minor: taxMinor,
      total_amount_minor: totalMinor,
      paid_amount_minor: 0,
      due_date: dueDate,
      status: 'issued',
      issued_at: new Date().toISOString(),
      notes: notes || null,
      created_by: ctx.userId,
    })
    .select('id, invoice_number')
    .single()

  if (error || !data) return { error: dbErr(error, 'Could not generate subscription invoice.') }

  await recordAuditLog(ctx.client, {
    institutionId: targetInstitutionId,
    actorUserId: ctx.userId,
    moduleName: 'Platform',
    actionName: 'PLATFORM_INVOICE_ISSUED',
    resourceType: 'platform_invoice',
    resourceId: data.id,
    metadata: { invoiceNumber, totalMinor, currencyCode },
    summary: `Issued subscription invoice ${invoiceNumber}`,
  })

  revalidatePath('/')
  return { invoiceNumber: data.invoice_number }
}

export async function recordPlatformPayment(
  callerInstitutionId: string,
  form: FormData
): Promise<{ error?: string; receiptNumber?: string }> {
  const ctx = await getAuthorizedContext(callerInstitutionId, 'platform.institutions.manage')
  if (!ctx || ctx.role !== 'super_admin') {
    return { error: 'Platform Super Admin access is required.' }
  }

  const invoiceId = cleanTextField(form, 'invoiceId', 36, true)
  const amountMinor = parsePaisa(form.get('amount'), false)
  const method = cleanTextField(form, 'method', 24, true) || 'bank_transfer'
  const reference = cleanTextField(form, 'reference', 100)
  const notes = cleanTextField(form, 'notes', 300)

  if (!validUuid(invoiceId) || amountMinor === null) {
    return { error: 'Select an invoice and enter a positive payment amount.' }
  }

  const { data: inv } = await ctx.client
    .from('platform_invoices')
    .select('id, institution_id, invoice_number, currency_code, total_amount_minor, paid_amount_minor, status')
    .eq('id', invoiceId)
    .maybeSingle()

  if (!inv) return { error: 'Invoice not found.' }
  const remaining = inv.total_amount_minor - inv.paid_amount_minor
  if (amountMinor > remaining) {
    return { error: 'Payment amount exceeds remaining invoice balance.' }
  }

  const receiptNumber = `SC-RCP-${crypto.randomUUID().replace(/-/g, '').slice(0, 8).toUpperCase()}`
  const { error: payErr } = await ctx.client.from('platform_payments').insert({
    invoice_id: inv.id,
    institution_id: inv.institution_id,
    receipt_number: receiptNumber,
    amount_minor: amountMinor,
    currency_code: inv.currency_code,
    method,
    reference: reference || null,
    verification_status: 'verified',
    verified_by: ctx.userId,
    verified_at: new Date().toISOString(),
    notes: notes || null,
    recorded_by: ctx.userId,
  })

  if (payErr) return { error: dbErr(payErr, 'Could not record payment.') }

  const newPaid = inv.paid_amount_minor + amountMinor
  const nextStatus: PlatformInvoiceStatus = newPaid >= inv.total_amount_minor ? 'paid' : 'partially_paid'
  await ctx.client
    .from('platform_invoices')
    .update({ paid_amount_minor: newPaid, status: nextStatus, updated_at: new Date().toISOString() })
    .eq('id', inv.id)

  await recordAuditLog(ctx.client, {
    institutionId: inv.institution_id,
    actorUserId: ctx.userId,
    moduleName: 'Platform',
    actionName: 'PLATFORM_PAYMENT_RECORDED',
    resourceType: 'platform_payment',
    resourceId: inv.id,
    metadata: { receiptNumber, amountMinor, method, invoiceNumber: inv.invoice_number },
    summary: `Verified payment ${receiptNumber} for ${inv.invoice_number}`,
  })

  revalidatePath('/')
  return { receiptNumber }
}

export async function runAutomatedPaymentReminders(
  callerInstitutionId: string
): Promise<{ error?: string; sentCount?: number; message?: string }> {
  const ctx = await getAuthorizedContext(callerInstitutionId, 'platform.institutions.manage')
  if (!ctx || ctx.role !== 'super_admin') {
    return { error: 'Platform Super Admin access is required.' }
  }

  const { data: openInvoices } = await ctx.client
    .from('platform_invoices')
    .select('id, institution_id, invoice_number, total_amount_minor, paid_amount_minor, currency_code, due_date, status')
    .in('status', ['issued', 'partially_paid', 'overdue'])
    .limit(500)

  const today = new Date().toISOString().slice(0, 10)
  let sentCount = 0
  const admin = createSupabaseAdminClient()

  for (const inv of openInvoices ?? []) {
    const stage = determineReminderStage(inv.due_date, today)
    if (!stage) continue

    // Mark overdue invoices automatically
    if (inv.due_date < today && inv.status !== 'overdue') {
      await ctx.client.from('platform_invoices').update({ status: 'overdue', updated_at: new Date().toISOString() }).eq('id', inv.id)
    }

    const balance = (inv.total_amount_minor - inv.paid_amount_minor) / 100
    const message = `Invoice ${inv.invoice_number} (${inv.currency_code} ${balance.toFixed(2)}) — ${stage.replace('_', ' ')}. Due ${inv.due_date}.`

    const { error: remErr } = await ctx.client.from('platform_payment_reminders').insert({
      invoice_id: inv.id,
      institution_id: inv.institution_id,
      stage,
      channel: 'in_app',
      status: 'sent',
      message,
    })

    if (remErr) continue // already sent (deduplicated via unique constraint)

    if (admin) {
      const { data: instAdmins } = await admin
        .from('institution_memberships')
        .select('user_id')
        .eq('institution_id', inv.institution_id)
        .eq('role', 'admin')
        .eq('active', true)
      for (const a of instAdmins ?? []) {
        await dispatchNotification(admin, {
          institutionId: inv.institution_id,
          recipientUserId: a.user_id,
          eventType: stage.startsWith('overdue') || stage === 'escalation' ? 'payment_overdue' : 'fee_reminder',
          title: `ScopeOS Billing Reminder: ${inv.invoice_number}`,
          body: message,
          dedupKey: `plat_rem:${inv.id}:${stage}:${a.user_id}`,
        })
      }
    }
    sentCount++
  }

  revalidatePath('/')
  return { sentCount, message: `Processed open invoices and dispatched ${sentCount} new reminder(s).` }
}

// ============================================================================
// PLATFORM-WIDE COMMUNICATION BROADCASTS
// ============================================================================

export async function sendPlatformBroadcast(
  callerInstitutionId: string,
  form: FormData
): Promise<{ error?: string; recipientCount?: number; message?: string }> {
  const ctx = await getAuthorizedContext(callerInstitutionId, 'platform.institutions.manage')
  if (!ctx || ctx.role !== 'super_admin') {
    return { error: 'Platform Super Admin access is required.' }
  }

  const broadcastType = cleanTextField(form, 'broadcastType', 32, true) || 'general'
  const targetScope = cleanTextField(form, 'targetScope', 32, true) || 'all'
  const title = cleanTextField(form, 'title', 160, true)
  const body = cleanTextField(form, 'body', 2000, true)
  const targetInstitutionId = cleanTextField(form, 'targetInstitutionId', 36)

  if (!title || !body) return { error: 'Provide broadcast subject and message body.' }

  const admin = createSupabaseAdminClient()
  const db = admin ?? ctx.client

  let institutionIds: string[] = []
  if (targetScope === 'single_institution' && validUuid(targetInstitutionId)) {
    institutionIds = [targetInstitutionId]
  } else if (targetScope === 'overdue') {
    const { data: overdue } = await db.from('platform_invoices').select('institution_id').eq('status', 'overdue')
    institutionIds = Array.from(new Set((overdue ?? []).map(o => o.institution_id)))
  } else if (targetScope === 'trial') {
    const { data: trials } = await db.from('institutions').select('id').eq('lifecycle_status', 'trial')
    institutionIds = (trials ?? []).map(t => t.id)
  } else {
    const { data: allInsts } = await db.from('institutions').select('id').eq('active', true)
    institutionIds = (allInsts ?? []).map(i => i.id)
  }

  const { data: broadcast, error: bErr } = await ctx.client
    .from('platform_broadcasts')
    .insert({
      sender_user_id: ctx.userId,
      broadcast_type: broadcastType,
      target_scope: targetScope,
      target_institution_ids: institutionIds,
      title,
      body,
      channels: ['in_app'],
      sent_at: new Date().toISOString(),
      status: 'sent',
      recipient_count: 0,
    })
    .select('id')
    .single()

  if (bErr || !broadcast) return { error: dbErr(bErr, 'Could not send broadcast.') }

  let recipientCount = 0
  if (admin && institutionIds.length > 0) {
    const { data: admins } = await admin
      .from('institution_memberships')
      .select('institution_id, user_id')
      .in('institution_id', institutionIds)
      .eq('role', 'admin')
      .eq('active', true)

    for (const a of admins ?? []) {
      await ctx.client.from('platform_broadcast_recipients').upsert(
        {
          broadcast_id: broadcast.id,
          institution_id: a.institution_id,
          recipient_user_id: a.user_id,
          delivery_status: 'delivered',
        },
        { onConflict: 'broadcast_id,recipient_user_id' }
      )
      await dispatchNotification(admin, {
        institutionId: a.institution_id,
        recipientUserId: a.user_id,
        eventType: 'platform_broadcast',
        title,
        body,
        linkModule: 'Notices',
        dedupKey: `bc:${broadcast.id}:${a.user_id}`,
      })
      recipientCount++
    }
  }

  await ctx.client.from('platform_broadcasts').update({ recipient_count: recipientCount }).eq('id', broadcast.id)

  await recordAuditLog(ctx.client, {
    institutionId: callerInstitutionId,
    actorUserId: ctx.userId,
    moduleName: 'Platform',
    actionName: 'PLATFORM_BROADCAST_SENT',
    resourceType: 'platform_broadcast',
    resourceId: broadcast.id,
    metadata: { broadcastType, targetScope, recipientCount },
    summary: `Sent platform broadcast "${title}" to ${recipientCount} administrator(s)`,
  })

  revalidatePath('/')
  return { recipientCount, message: `Broadcast sent to ${recipientCount} institutional administrator(s).` }
}

export async function updatePlatformSettings(
  institutionId: string,
  form: FormData
): Promise<{ error?: string; message?: string }> {
  const ctx = await getAuthorizedContext(institutionId, 'platform.settings.manage')
  if (!ctx || ctx.role !== 'super_admin') {
    return { error: 'Platform Super Admin access is required.' }
  }

  const platformName = cleanTextField(form, 'platformName', 80, true)
  const platformDomain = cleanTextField(form, 'platformDomain', 160, true)
  const defaultTimezone = cleanTextField(form, 'defaultTimezone', 60, true)
  const defaultCurrency = (cleanTextField(form, 'defaultCurrency', 3, true) || 'USD').toUpperCase()
  const allowPublicRegistration = form.get('allowPublicRegistration') === 'on'
  const studentFeePortalEnabled = form.get('studentFeePortalEnabled') === 'on'

  if (!platformName || !platformDomain || !defaultTimezone || !/^[A-Z]{3}$/.test(defaultCurrency)) {
    return { error: 'Check platform name, domain, timezone, and currency code.' }
  }

  const { error } = await ctx.client
    .from('platform_settings')
    .update({
      platform_name: platformName,
      platform_domain: platformDomain,
      default_timezone: defaultTimezone,
      default_currency: defaultCurrency,
      allow_public_registration: allowPublicRegistration,
      student_fee_portal_enabled: studentFeePortalEnabled,
      updated_at: new Date().toISOString(),
    })
    .eq('id', 'scopeos-default')

  if (error) return { error: error.message || 'Could not update platform settings.' }

  await recordAuditLog(ctx.client, {
    institutionId,
    actorUserId: ctx.userId,
    moduleName: 'Platform',
    actionName: 'PLATFORM_SETTINGS_UPDATED',
    resourceType: 'platform_settings',
    resourceId: 'scopeos-default',
    metadata: { studentFeePortalEnabled, allowPublicRegistration, defaultTimezone, defaultCurrency },
    summary: `Updated ScopeOS platform settings`,
  })

  revalidatePath('/')
  return { message: 'Platform configuration saved.' }
}
