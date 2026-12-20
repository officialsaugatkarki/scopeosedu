import test from 'node:test'
import assert from 'node:assert/strict'

type Invoice = {
  id: string
  totalPaisa: number
  paidPaisa: number
  status: 'unpaid' | 'partially_paid' | 'paid'
}

type Payment = {
  id: string
  receiptNumber: string
  amountPaisa: number
  requestId: string
  status: 'completed' | 'reversed'
  voucherId: string
  reversalOfId?: string
}

type JournalLine = {
  voucherId: string
  accountCode: string
  debitPaisa: number
  creditPaisa: number
}

type Voucher = {
  id: string
  status: 'posted' | 'reversed'
}

class LedgerSimulator {
  invoice: Invoice = { id: 'inv-1', totalPaisa: 2_000_000, paidPaisa: 0, status: 'unpaid' } // NPR 20,000.00
  payments: Payment[] = []
  vouchers: Voucher[] = []
  lines: JournalLine[] = []
  bankBalancePaisa = 0
  private seq = 1

  recordPayment(amountPaisa: number, requestId: string) {
    const existing = this.payments.find(p => p.requestId === requestId)
    if (existing) return { duplicate: true, payment: existing }

    if (amountPaisa <= 0 || this.invoice.paidPaisa + amountPaisa > this.invoice.totalPaisa) {
      throw new Error('Payment amount must be positive and not exceed remaining balance')
    }

    const voucherId = `v-${this.seq}`
    const receiptNumber = `RCP-2083-000${this.seq}`
    const payId = `pay-${this.seq}`
    this.seq += 1

    this.vouchers.push({ id: voucherId, status: 'posted' })
    this.lines.push(
      { voucherId, accountCode: '1002', debitPaisa: amountPaisa, creditPaisa: 0 },
      { voucherId, accountCode: '4001', debitPaisa: 0, creditPaisa: amountPaisa }
    )

    const payment: Payment = {
      id: payId,
      receiptNumber,
      amountPaisa,
      requestId,
      status: 'completed',
      voucherId,
    }
    this.payments.push(payment)

    this.invoice.paidPaisa += amountPaisa
    this.invoice.status = this.invoice.paidPaisa >= this.invoice.totalPaisa ? 'paid' : 'partially_paid'
    this.bankBalancePaisa += amountPaisa

    return { duplicate: false, payment }
  }

  reversePayment(paymentId: string, reason: string) {
    if (!reason.trim()) throw new Error('Reversal reason is required')
    const orig = this.payments.find(p => p.id === paymentId && p.status === 'completed' && p.amountPaisa > 0)
    if (!orig) throw new Error('Completed payment not found or already reversed')

    const origVoucher = this.vouchers.find(v => v.id === orig.voucherId && v.status === 'posted')
    assert.ok(origVoucher, 'Original GL voucher must be posted')
    origVoucher.status = 'reversed'

    const revVoucherId = `v-rev-${this.seq}`
    this.vouchers.push({ id: revVoucherId, status: 'posted' })
    for (const line of this.lines.filter(l => l.voucherId === orig.voucherId)) {
      this.lines.push({
        voucherId: revVoucherId,
        accountCode: line.accountCode,
        debitPaisa: line.creditPaisa,
        creditPaisa: line.debitPaisa,
      })
    }

    orig.status = 'reversed'
    const revPay: Payment = {
      id: `rev-${orig.id}`,
      receiptNumber: `REV-${orig.receiptNumber}`,
      amountPaisa: -orig.amountPaisa,
      requestId: `rev-req-${this.seq++}`,
      status: 'completed',
      voucherId: revVoucherId,
      reversalOfId: orig.id,
    }
    this.payments.push(revPay)

    this.invoice.paidPaisa = Math.max(0, this.invoice.paidPaisa - orig.amountPaisa)
    this.invoice.status =
      this.invoice.paidPaisa === 0
        ? 'unpaid'
        : this.invoice.paidPaisa >= this.invoice.totalPaisa
          ? 'paid'
          : 'partially_paid'
    this.bankBalancePaisa -= orig.amountPaisa
    return revPay
  }

  get outstandingPaisa() {
    return this.invoice.totalPaisa - this.invoice.paidPaisa
  }

  get trialBalance() {
    const totalDebits = this.lines.reduce((s, l) => s + l.debitPaisa, 0)
    const totalCredits = this.lines.reduce((s, l) => s + l.creditPaisa, 0)
    const cashNet = this.lines
      .filter(l => l.accountCode === '1002')
      .reduce((s, l) => s + l.debitPaisa - l.creditPaisa, 0)
    const incomeNet = this.lines
      .filter(l => l.accountCode === '4001')
      .reduce((s, l) => s + l.creditPaisa - l.debitPaisa, 0)
    return { totalDebits, totalCredits, cashNet, incomeNet }
  }
}

test('Audit Financial Scenario: NPR 20,000 invoice -> 8k, 7k, 5k payments -> reverse 7k payment reconciles completely', () => {
  const sim = new LedgerSimulator()

  // Initial state: NPR 20,000 unpaid
  assert.equal(sim.outstandingPaisa, 2_000_000)
  assert.equal(sim.invoice.status, 'unpaid')

  // Payment 1: NPR 8,000 -> Outstanding NPR 12,000
  const p1 = sim.recordPayment(800_000, 'req-1')
  assert.equal(p1.duplicate, false)
  assert.equal(sim.invoice.paidPaisa, 800_000)
  assert.equal(sim.outstandingPaisa, 1_200_000)
  assert.equal(sim.invoice.status, 'partially_paid')
  assert.equal(sim.bankBalancePaisa, 800_000)

  // Duplicate idempotency retry with same request_id
  const p1Dup = sim.recordPayment(800_000, 'req-1')
  assert.equal(p1Dup.duplicate, true)
  assert.equal(sim.outstandingPaisa, 1_200_000)

  // Payment 2: NPR 7,000 -> Outstanding NPR 5,000
  const p2 = sim.recordPayment(700_000, 'req-2')
  assert.equal(sim.invoice.paidPaisa, 1_500_000)
  assert.equal(sim.outstandingPaisa, 500_000)
  assert.equal(sim.invoice.status, 'partially_paid')
  assert.equal(sim.bankBalancePaisa, 1_500_000)

  // Payment 3: NPR 5,000 -> Outstanding NPR 0 (paid)
  const p3 = sim.recordPayment(500_000, 'req-3')
  assert.ok(p3.payment.id)
  assert.equal(sim.invoice.paidPaisa, 2_000_000)
  assert.equal(sim.outstandingPaisa, 0)
  assert.equal(sim.invoice.status, 'paid')
  assert.equal(sim.bankBalancePaisa, 2_000_000)

  // Overpayment guard must reject additional payment
  assert.throws(() => sim.recordPayment(100, 'req-4'))

  // Reverse Payment 2 (NPR 7,000) -> Outstanding becomes NPR 7,000, Paid becomes NPR 13,000
  const rev = sim.reversePayment(p2.payment.id, 'Bank clearing returned')
  assert.equal(rev.amountPaisa, -700_000)
  assert.equal(p2.payment.status, 'reversed')
  assert.equal(sim.invoice.paidPaisa, 1_300_000)
  assert.equal(sim.outstandingPaisa, 700_000)
  assert.equal(sim.invoice.status, 'partially_paid')
  assert.equal(sim.bankBalancePaisa, 1_300_000)

  // Ledger preserves all 4 rows (3 original + 1 negative reversal), never deleted
  assert.equal(sim.payments.length, 4)
  assert.equal(new Set(sim.payments.map(p => p.receiptNumber)).size, 4)

  // Reversing an already reversed payment must fail
  assert.throws(() => sim.reversePayment(p2.payment.id, 'Duplicate reversal attempt'))

  // Trial Balance debits === credits and reconciles with bank & income = NPR 13,000
  const tb = sim.trialBalance
  assert.equal(tb.totalDebits, tb.totalCredits)
  assert.equal(tb.cashNet, 1_300_000)
  assert.equal(tb.incomeNet, 1_300_000)
  assert.equal(tb.cashNet, sim.bankBalancePaisa)
})
