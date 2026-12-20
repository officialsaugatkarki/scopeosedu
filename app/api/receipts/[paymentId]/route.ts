import { NextRequest, NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/supabase/server'
import { buildInstitutionalPdf } from '@/lib/pdf/simple-pdf'
import { uuidSchema } from '@/lib/validation'

const formatNpr = (paisa: number) =>
  `NPR ${(paisa / 100).toLocaleString('en-NP', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ paymentId: string }> }
) {
  const { paymentId } = await context.params
  if (!uuidSchema.safeParse(paymentId).success) {
    return NextResponse.json({ error: 'Invalid payment ID' }, { status: 400 })
  }

  const client = await createSupabaseServerClient()
  const {
    data: { user },
  } = await client.auth.getUser()

  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  // Try fee_invoice_payments first (RLS enforces accountant/admin/student-self/verified-parent)
  const { data: invPay } = await client
    .from('fee_invoice_payments')
    .select('id, institution_id, invoice_id, student_id, receipt_number, amount_paisa, method, reference, status, reversal_reason, notes, recorded_at')
    .eq('id', paymentId)
    .maybeSingle()

  if (invPay) {
    const [{ data: inst }, { data: settings }, { data: student }, { data: invoice }] = await Promise.all([
      client.from('institutions').select('name').eq('id', invPay.institution_id).maybeSingle(),
      client.from('institution_settings').select('legal_name, address, phone, email').eq('institution_id', invPay.institution_id).maybeSingle(),
      client.from('students').select('full_name, admission_number, program, roll_number').eq('id', invPay.student_id).maybeSingle(),
      client.from('fee_invoices').select('invoice_number, total_paisa, paid_paisa, due_date').eq('id', invPay.invoice_id).maybeSingle(),
    ])

    const collegeName = settings?.legal_name || inst?.name || 'ScopeOS Institution'
    const remaining = invoice ? Math.max(0, invoice.total_paisa - invoice.paid_paisa) : 0

    const formattedDate = new Intl.DateTimeFormat('en-NP', {
      timeZone: 'Asia/Kathmandu',
      year: 'numeric',
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    }).format(new Date(invPay.recorded_at))

    const pdf = buildInstitutionalPdf({
      title: `${collegeName} — Official Fee Receipt`,
      subtitle: `${settings?.address || ''} ${settings?.phone ? `· ${settings.phone}` : ''} ${settings?.email ? `· ${settings.email}` : ''}`.trim() || 'Official Fee Receipt · ScopeOS',
      lines: [
        { text: `Receipt Number: ${invPay.receipt_number}`, bold: true, size: 13, yStep: 22 },
        { text: `Status: ${invPay.status.toUpperCase()}`, bold: true, size: 10, yStep: 18 },
        { text: `Payment Date (NPT): ${formattedDate}`, yStep: 18 },
        { text: '--------------------------------------------------------------------------', yStep: 18 },
        { text: `Student Name: ${student?.full_name || 'Student'}`, bold: true, size: 11 },
        { text: `Admission No: ${student?.admission_number || '-'}   |   Program: ${student?.program || '-'}` },
        { text: `Roll Number: ${student?.roll_number || '-'}`, yStep: 22 },
        { text: '--------------------------------------------------------------------------', yStep: 18 },
        { text: `Invoice Number: ${invoice?.invoice_number || '-'} (Due: ${invoice?.due_date || '-'})` },
        { text: `Payment Method: ${invPay.method.replace('_', ' ').toUpperCase()}` },
        { text: `Reference: ${invPay.reference || 'N/A'}` },
        { text: `Amount Paid: ${formatNpr(invPay.amount_paisa)}`, bold: true, size: 13, yStep: 22 },
        { text: `Invoice Total: ${invoice ? formatNpr(invoice.total_paisa) : '-'}   |   Total Paid: ${invoice ? formatNpr(invoice.paid_paisa) : '-'}` },
        { text: `Outstanding Balance: ${formatNpr(remaining)}`, bold: true, size: 11, yStep: 22 },
        ...(invPay.reversal_reason ? [{ text: `Reversal Reason: ${invPay.reversal_reason}` }] : []),
        ...(invPay.notes ? [{ text: `Notes: ${invPay.notes}` }] : []),
        { text: '--------------------------------------------------------------------------', yStep: 22 },
        { text: `Issued By Account ID: ${user.id.slice(0, 8).toUpperCase()}`, size: 9 },
      ],
      footer: `${collegeName} · Powered by ScopeOS (https://scopeos.com.np) · Asia/Kathmandu`,
    })

    const safeReceiptFile = String(invPay.receipt_number || 'receipt').replace(/[^a-zA-Z0-9._-]/g, '_')
    return new NextResponse(Buffer.from(pdf), {
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="${safeReceiptFile}.pdf"`,
        'Cache-Control': 'private, no-store',
      },
    })
  }

  // Fallback to legacy student_fee_payments
  const { data: legacyPay } = await client
    .from('student_fee_payments')
    .select('id, institution_id, charge_id, amount_paisa, method, receipt_number, recorded_at')
    .eq('id', paymentId)
    .maybeSingle()

  if (!legacyPay) {
    return NextResponse.json({ error: 'Receipt not found or access denied' }, { status: 404 })
  }

  const { data: charge } = await client
    .from('student_fee_charges')
    .select('student_id, description, category, amount_paisa')
    .eq('id', legacyPay.charge_id)
    .maybeSingle()

  const [{ data: inst }, { data: settings }, { data: student }, { data: allChargePays }] = await Promise.all([
    client.from('institutions').select('name').eq('id', legacyPay.institution_id).maybeSingle(),
    client.from('institution_settings').select('legal_name, address, phone, email').eq('institution_id', legacyPay.institution_id).maybeSingle(),
    charge ? client.from('students').select('full_name, admission_number, program').eq('id', charge.student_id).maybeSingle() : Promise.resolve({ data: null }),
    client.from('student_fee_payments').select('amount_paisa').eq('charge_id', legacyPay.charge_id),
  ])

  const totalPaidForCharge = (allChargePays ?? []).reduce((s, p) => s + Number(p.amount_paisa), 0)
  const outstanding = charge ? Math.max(0, charge.amount_paisa - totalPaidForCharge) : 0
  const rcpNo = legacyPay.receipt_number || `RCP-${legacyPay.id.slice(0, 8).toUpperCase()}`
  const institutionName = settings?.legal_name || inst?.name || 'Institution'

  const pdf = buildInstitutionalPdf({
    title: `${institutionName} — Official Fee Receipt`,
    subtitle: `${settings?.address || ''} ${settings?.phone ? `· ${settings.phone}` : ''}`.trim() || 'Official Fee Receipt · ScopeOS',
    lines: [
      { text: `Receipt Number: ${rcpNo}`, bold: true, size: 13, yStep: 20 },
      { text: `Payment Date: ${legacyPay.recorded_at.slice(0, 19).replace('T', ' ')}`, yStep: 18 },
      { text: `Student: ${student?.full_name || 'Student'} (${student?.admission_number || '-'})` },
      { text: `Program: ${student?.program || '-'}`, yStep: 20 },
      { text: `Fee Category: ${charge?.category || '-'} — ${charge?.description || '-'}` },
      { text: `Method: ${legacyPay.method.replace('_', ' ').toUpperCase()}` },
      { text: `Amount Paid: ${formatNpr(legacyPay.amount_paisa)}`, bold: true, size: 13, yStep: 20 },
      { text: `Outstanding Balance on Charge: ${formatNpr(outstanding)}`, bold: true },
    ],
    footer: `${institutionName} · Powered by ScopeOS (https://scopeos.com.np) · Asia/Kathmandu`,
  })

  return new NextResponse(Buffer.from(pdf), {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="${rcpNo}.pdf"`,
      'Cache-Control': 'private, no-store',
    },
  })
}
