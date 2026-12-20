import type { Metadata } from 'next'
import Link from 'next/link'
import { LegalPageShell } from '@/components/public/legal-page-shell'

export const metadata: Metadata = {
  title: 'Terms and Conditions | ScopeOS',
  description: 'Terms governing use of the ScopeOS multi-tenant education management platform.',
}

export default function TermsPage() {
  return (
    <LegalPageShell
      eyebrow="Legal · Terms"
      title="Terms and Conditions"
      summary="These terms govern access to and use of the ScopeOS platform by educational institutions, authorized administrators, staff, teachers, students, and guardians."
    >
      <section>
        <h2>1. Platform Overview &amp; Account Hierarchy</h2>
        <p>
          ScopeOS is an independent multi-tenant education management platform. Unrestricted public
          registration of institutional administrator accounts is not offered. Each institution is
          onboarded and activated by ScopeOS platform administration, which provisions the initial
          institutional administrator. Institutional administrators manage staff, custom roles,
          teachers, students, and verified parent/guardian accounts within their tenant.
        </p>
      </section>

      <section>
        <h2>2. Institutional Responsibilities</h2>
        <ul>
          <li>Maintain accurate institutional records, academic assignments, and guardian verification status.</li>
          <li>Obtain any required notices or parental/student consents before uploading personal or minor data.</li>
          <li>Assign least-privilege roles and promptly revoke access for departing personnel.</li>
          <li>Verify financial entries, official circulars, and examination results before publication.</li>
          <li>Protect login credentials and enable multi-factor authentication (MFA) where supported.</li>
        </ul>
      </section>

      <section>
        <h2>3. Acceptable Use</h2>
        <p>Users must not:</p>
        <ul>
          <li>Attempt to access data belonging to another institution, user, student, or family.</li>
          <li>Circumvent authentication, Row Level Security, rate limits, or role-based restrictions.</li>
          <li>Upload malicious executables, unlawful content, or infringing third-party material.</li>
          <li>Misrepresent identities, forge receipts/notices, or interfere with platform availability.</li>
          <li>Use ScopeOS communications for spam, harassment, or unauthorized solicitation.</li>
        </ul>
      </section>

      <section>
        <h2>4. Subscriptions, Pricing &amp; Billing</h2>
        <p>
          Institutional subscriptions, custom pricing, discounts, billing frequencies, and invoicing
          terms are agreed directly with ScopeOS and reflected on institutional invoices. Payment
          reminders do not automatically delete institutional records. Suspension for non-payment
          occurs only according to contractual terms and authorized platform action. See our{' '}
          <Link href="/legal/refund">Refund Policy</Link> for cancellation and dispute rules.
        </p>
      </section>

      <section>
        <h2>5. Intellectual Property &amp; Institutional Data</h2>
        <p>
          ScopeOS retains rights to its software, architecture, trademarks, and interface design.
          Each participating institution retains ownership of the educational, student, staff,
          document, and financial data it creates or uploads into its workspace.
        </p>
      </section>

      <section>
        <h2>6. External Integrations &amp; Third-Party Providers</h2>
        <p>
          Optional features—such as WebRTC video/audio media (LiveKit/Jitsi), external object storage,
          or email delivery—depend on third-party infrastructure configured for the deployment.
          Availability and usage costs of those external services remain subject to their respective
          service terms and configured allowances.
        </p>
      </section>

      <section>
        <h2>7. Service Limitations &amp; Liability</h2>
        <p>
          ScopeOS works to maintain reliable, secure operation, but does not warrant uninterrupted
          availability during maintenance, network disruptions, or external provider outages. To the
          maximum extent permitted by applicable law, ScopeOS’s aggregate liability is limited to
          subscription fees paid by the affected institution during the preceding twelve (12) months.
        </p>
      </section>

      <section>
        <h2>8. Termination &amp; Contact</h2>
        <p>
          Institutions may request contract termination or data export as outlined in their agreement.
          Questions regarding these terms may be sent to{' '}
          <a href="mailto:hello@scopeos.com.np">hello@scopeos.com.np</a>.
        </p>
      </section>
    </LegalPageShell>
  )
}
