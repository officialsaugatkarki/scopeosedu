export type BillingCycle = 'monthly' | 'quarterly' | 'annual' | 'custom'
export type DiscountType = 'none' | 'percent' | 'fixed'
export type PlatformInvoiceStatus =
  | 'draft'
  | 'issued'
  | 'partially_paid'
  | 'paid'
  | 'overdue'
  | 'cancelled'
  | 'credited'

export type ReminderStage =
  | 'upcoming_7d'
  | 'due_today'
  | 'overdue_3d'
  | 'overdue_7d'
  | 'overdue_14d'
  | 'escalation'

export function calculateDiscountMinor(
  baseMinor: number,
  discountType: DiscountType,
  discountValue: number
): number {
  const safeBase = Math.max(0, Math.round(baseMinor))
  if (safeBase === 0 || discountType === 'none' || !Number.isFinite(discountValue) || discountValue <= 0) {
    return 0
  }
  if (discountType === 'percent') {
    const pct = Math.min(100, discountValue)
    return Math.round((safeBase * pct) / 100)
  }
  // fixed discountValue is provided in major currency units when entered from forms -> convert safely to minor units by caller
  return Math.min(safeBase, Math.round(discountValue))
}

export function calculateContractFinalPriceMinor(params: {
  basePriceMinor: number
  discountType: DiscountType
  discountValue: number
}): { discountMinor: number; finalMinor: number } {
  const base = Math.max(0, Math.round(params.basePriceMinor))
  const discountMinor = calculateDiscountMinor(base, params.discountType, params.discountValue)
  return { discountMinor, finalMinor: Math.max(0, base - discountMinor) }
}

export function normalizeToMonthlyMinor(finalPriceMinor: number, billingCycle: BillingCycle): number {
  const amt = Math.max(0, Math.round(finalPriceMinor))
  if (billingCycle === 'monthly') return amt
  if (billingCycle === 'quarterly') return Math.round(amt / 3)
  if (billingCycle === 'annual') return Math.round(amt / 12)
  return Math.round(amt / 12)
}

export function computeCommercialMetrics(params: {
  subscriptions: {
    institution_id: string
    billing_cycle: BillingCycle
    final_price_minor: number
    base_price_minor: number
    status: string
    expires_at?: string | null
    created_at?: string | null
  }[]
  invoices: {
    institution_id: string
    total_amount_minor: number
    paid_amount_minor: number
    discount_amount_minor: number
    status: string
    due_date: string
    issued_at?: string | null
    created_at?: string | null
  }[]
  payments: {
    amount_minor: number
    verification_status: string
    recorded_at: string
  }[]
  dateRange?: { fromIso?: string; toIso?: string }
  todayIso?: string
}): {
  activeSubscriptions: number
  expiringSoonCount: number
  mrrMinor: number
  arrMinor: number
  collectedInPeriodMinor: number
  outstandingReceivablesMinor: number
  overdueInvoiceCount: number
  discountsGrantedMinor: number
} {
  const today = (params.todayIso ?? new Date().toISOString()).slice(0, 10)
  const todayMs = Date.parse(`${today}T00:00:00Z`)
  const thirtyDaysLater = new Date(todayMs + 30 * 86_400_000).toISOString().slice(0, 10)

  const activeSubs = params.subscriptions.filter(s => s.status === 'active' || s.status === 'past_due')
  const mrrMinor = activeSubs.reduce(
    (sum, s) => sum + normalizeToMonthlyMinor(s.final_price_minor, s.billing_cycle),
    0
  )
  const expiringSoonCount = activeSubs.filter(
    s => s.expires_at && s.expires_at.slice(0, 10) >= today && s.expires_at.slice(0, 10) <= thirtyDaysLater
  ).length

  const fromMs = params.dateRange?.fromIso ? Date.parse(params.dateRange.fromIso) : null
  const toMs = params.dateRange?.toIso ? Date.parse(params.dateRange.toIso) : null
  const inRange = (iso?: string | null) => {
    if (!iso) return true
    const ms = Date.parse(iso)
    if (Number.isNaN(ms)) return false
    if (fromMs !== null && ms < fromMs) return false
    if (toMs !== null && ms > toMs) return false
    return true
  }

  const collectedInPeriodMinor = params.payments
    .filter(p => p.verification_status === 'verified' && p.amount_minor > 0 && inRange(p.recorded_at))
    .reduce((sum, p) => sum + p.amount_minor, 0)

  const openInvoices = params.invoices.filter(
    i => !['cancelled', 'credited', 'draft', 'paid'].includes(i.status)
  )
  const outstandingReceivablesMinor = openInvoices.reduce(
    (sum, i) => sum + Math.max(0, i.total_amount_minor - i.paid_amount_minor),
    0
  )
  const overdueInvoiceCount = openInvoices.filter(
    i => i.status === 'overdue' || i.due_date.slice(0, 10) < today
  ).length

  const discountsGrantedMinor = params.invoices
    .filter(i => i.status !== 'cancelled' && inRange(i.issued_at || i.created_at))
    .reduce((sum, i) => sum + Math.max(0, i.discount_amount_minor), 0)

  return {
    activeSubscriptions: activeSubs.length,
    expiringSoonCount,
    mrrMinor,
    arrMinor: mrrMinor * 12,
    collectedInPeriodMinor,
    outstandingReceivablesMinor,
    overdueInvoiceCount,
    discountsGrantedMinor,
  }
}

export function determineReminderStage(dueDate: string, todayIso?: string): ReminderStage | null {
  const today = (todayIso ?? new Date().toISOString()).slice(0, 10)
  const dueMs = Date.parse(`${dueDate.slice(0, 10)}T00:00:00Z`)
  const todayMs = Date.parse(`${today}T00:00:00Z`)
  if (Number.isNaN(dueMs) || Number.isNaN(todayMs)) return null

  const daysDiff = Math.round((todayMs - dueMs) / 86_400_000) // positive = overdue
  if (daysDiff === -7) return 'upcoming_7d'
  if (daysDiff === 0) return 'due_today'
  if (daysDiff >= 3 && daysDiff < 7) return 'overdue_3d'
  if (daysDiff >= 7 && daysDiff < 14) return 'overdue_7d'
  if (daysDiff >= 14 && daysDiff < 30) return 'overdue_14d'
  if (daysDiff >= 30) return 'escalation'
  return null
}

export function formatCurrencyMinor(amountMinor: number, currencyCode = 'USD'): string {
  const major = amountMinor / 100
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: currencyCode.toUpperCase(),
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(major)
  } catch {
    return `${currencyCode.toUpperCase()} ${major.toFixed(2)}`
  }
}
