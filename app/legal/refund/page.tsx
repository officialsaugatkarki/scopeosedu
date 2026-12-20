import type { Metadata } from 'next'
import Link from 'next/link'
import { LegalPageShell } from '@/components/public/legal-page-shell'

export const metadata: Metadata = {
  title: 'Refund Policy | ScopeOS',
  description: 'Subscription cancellation, refund eligibility, credits, and billing dispute procedures for ScopeOS.',
}

export default function RefundPolicyPage() {
  return (
    <LegalPageShell
      eyebrow="Legal · Billing & Refunds"
      title="Refund & Cancellation Policy"
      summary="ScopeOS believes in transparent institutional billing with no hidden charges, deceptive renewals, or automatic data deletion."
    >
      <section>
        <h2>1. Subscription Billing &amp; Quotes</h2>
        <p>
          Institutional subscriptions are billed monthly, quarterly, or annually under the written
          plan or custom contract assigned to your institution by ScopeOS. Applicable taxes,
          discounts, and currency are clearly itemized on every issued invoice before payment is due.
        </p>
      </section>

      <section>
        <h2>2. Cancellations</h2>
        <ul>
          <li>Institutions may cancel renewal at any time before the next billing cycle by notifying ScopeOS in writing at <a href="mailto:hello@scopeos.com.np">hello@scopeos.com.np</a>.</li>
          <li>Service remains active through the end of the current paid period unless an immediate shutdown is requested by the institution’s primary authorized representative.</li>
          <li>Cancelling a subscription does not immediately erase institutional records; data export coordination is offered prior to final archival or deletion.</li>
        </ul>
      </section>

      <section>
        <h2>3. Refund Eligibility</h2>
        <ul>
          <li><strong>Duplicate or erroneous charges:</strong> Fully refunded or credited once verified against bank/payment records.</li>
          <li><strong>Billing calculation errors:</strong> Adjusted via credit note or refund for the overbilled difference.</li>
          <li><strong>Annual contracts cancelled early:</strong> Unless otherwise stated in a custom contract, unused future months are eligible for review as prorated credit or refund minus any setup/migration work already completed and agreed contractual discounts.</li>
          <li><strong>Third-party pass-through costs:</strong> Actual external consumption charges (such as dedicated WebRTC media or SMS gateway usage) already incurred are non-refundable.</li>
        </ul>
      </section>

      <section>
        <h2>4. Payment Disputes</h2>
        <p>
          If an institution identifies an invoice discrepancy, contact{' '}
          <a href="mailto:hello@scopeos.com.np">hello@scopeos.com.np</a> with the invoice number and
          payment reference. No institution is automatically suspended simply because a dispute is
          under review. Approved refunds are processed via the original payment method or bank
          transfer within a reasonable banking settlement window.
        </p>
      </section>

      <section>
        <h2>5. Related Policies</h2>
        <p>
          Review our <Link href="/legal/terms">Terms and Conditions</Link> and{' '}
          <Link href="/legal/privacy">Privacy Policy</Link> for additional account and data handling
          details.
        </p>
      </section>
    </LegalPageShell>
  )
}
