import type { Metadata } from 'next'
import Link from 'next/link'
import { LegalPageShell } from '@/components/public/legal-page-shell'
import { DataRequestForm } from '@/components/public/data-request-form'

export const metadata: Metadata = {
  title: 'Data Deletion & Correction Request | ScopeOS',
  description: 'Submit a formal request to access, correct, export, or delete personal data handled by ScopeOS.',
}

export default function DataRequestPage() {
  return (
    <LegalPageShell
      eyebrow="Privacy Rights"
      title="Data Deletion & Correction Request"
      summary="Request access, correction, export, or deletion of personal data processed through ScopeOS. Requests are logged with a tracking reference for authorized review."
    >
      <section>
        <h2>How requests are processed</h2>
        <p>
          For records held on behalf of a school, college, or academy, ScopeOS coordinates with your
          institution’s authorized administrator after verifying your identity. Certain academic,
          financial, or audit-trail records may be legally required to be retained by the institution.
        </p>
        <p>
          For routine profile updates, active students, parents, and staff may also contact their
          institution administration directly. Review our{' '}
          <Link href="/legal/privacy">Privacy Policy</Link> for full details.
        </p>
      </section>

      <section>
        <h2>Submit a request</h2>
        <DataRequestForm />
      </section>
    </LegalPageShell>
  )
}
