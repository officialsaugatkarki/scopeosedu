import type { Metadata } from 'next'
import Link from 'next/link'
import { LegalPageShell } from '@/components/public/legal-page-shell'

export const metadata: Metadata = {
  title: 'Privacy Policy | ScopeOS',
  description: 'How ScopeOS collects, processes, stores, protects, and manages personal and institutional educational data.',
}

export default function PrivacyPolicyPage() {
  return (
    <LegalPageShell
      eyebrow="Legal · Privacy"
      title="Privacy Policy"
      summary="ScopeOS is committed to transparent, minimized processing of personal and institutional data across schools, colleges, universities, and academies."
    >
      <section>
        <h2>1. Who We Are &amp; Scope</h2>
        <p>
          ScopeOS (<strong>https://scopeos.com.np</strong>) operates a multi-tenant education management
          platform. Participating educational institutions act as the primary controller of their
          students’, parents’, teachers’, and staff members’ records, while ScopeOS processes that
          information on the institution’s behalf to deliver requested platform features.
        </p>
        <p>
          Privacy inquiries may be directed to{' '}
          <a href="mailto:privacy@scopeos.com.np">privacy@scopeos.com.np</a>.
        </p>
      </section>

      <section>
        <h2>2. Information We Collect</h2>
        <p>We apply data minimization and collect only information needed for requested workflows:</p>
        <ul>
          <li><strong>Account &amp; identity data:</strong> Full name, email address, phone number (optional/institutional), assigned role, department, and authentication metadata managed by Supabase Auth.</li>
          <li><strong>Institutional &amp; academic data:</strong> Institution profile, departments, programs, classes, sections, subjects, enrollments, attendance, assignments, submissions, grades, examination records, timetable entries, and library loans.</li>
          <li><strong>Guardian relationships:</strong> Verified parent-to-student links, verification history, and communication permissions.</li>
          <li><strong>Operational &amp; financial records:</strong> Fee structures, invoices, payment records, receipts, staff attendance, leave records, payroll records, and ScopeOS subscription billing records.</li>
          <li><strong>Communications &amp; documents:</strong> Messages sent inside authorized directories/groups, official notices, acknowledgements, and uploaded attachments stored in private institutional storage.</li>
          <li><strong>Technical &amp; audit logs:</strong> Authentication events, IP addresses where logged for security auditing, and operational audit trail entries.</li>
          <li><strong>Public inquiries:</strong> Information voluntarily submitted via our demo/contact forms, data requests, or email unsubscribe forms.</li>
        </ul>
      </section>

      <section>
        <h2>3. Why We Process Information</h2>
        <ul>
          <li>To authenticate users, enforce role-based access control, and isolate institutional tenants.</li>
          <li>To operate academic, administrative, communication, finance, HR, library, and live-class scheduling workflows configured by each institution.</li>
          <li>To maintain security, detect unauthorized access, and keep auditable institutional records.</li>
          <li>To manage institutional subscriptions, invoicing, support, and payment reminders.</li>
          <li>To respond to legal obligations, demo inquiries, and privacy rights requests.</li>
        </ul>
      </section>

      <section>
        <h2>4. Child &amp; Student Data Protection</h2>
        <p>
          ScopeOS is designed for educational institutions that may serve minors. Institutions are
          responsible for obtaining any required parental or guardian consent under applicable local
          laws (including, where applicable, Nepal’s Individual Privacy Act, 2075 (2018) and Electronic
          Transactions Act, 2063 (2008), or other regional student-privacy statutes) before enrolling
          students or linking guardian accounts.
        </p>
        <ul>
          <li>No unrestricted public signup is offered for students or parents.</li>
          <li>Parents gain access to a student’s information only after authorized institutional verification.</li>
          <li>Students cannot initiate unrestricted private direct messages with other students by default.</li>
          <li>Unpublished examination results remain hidden from students and parents.</li>
          <li>We do not sell student data or use educational records for third-party behavioral advertising.</li>
        </ul>
      </section>

      <section>
        <h2>5. Third-Party Services &amp; SDK Audit</h2>
        <p>The following infrastructure and SDK dependencies exist in the ScopeOS codebase:</p>
        <ul>
          <li><strong>Supabase (PostgreSQL, Auth, Storage):</strong> Hosts authentication sessions, relational data protected by Row Level Security, and private file storage where configured.</li>
          <li><strong>Vercel Analytics (<code>@vercel/analytics</code>):</strong> Optional aggregated web analytics loaded <em>only</em> if a visitor explicitly opts in via our cookie consent controls.</li>
          <li><strong>Optional Cloudflare R2 / Object Storage:</strong> Used only when deployed with external S3-compatible credentials for private uploaded files.</li>
          <li><strong>Optional WebRTC Provider (LiveKit / Jitsi):</strong> Required only if an institution enables live video/audio media inside ScopeOS Live classrooms.</li>
          <li><strong>Font loading:</strong> Uses system UI font stacks declared in CSS rather than third-party advertising trackers.</li>
        </ul>
        <p>
          We do not claim third-party security certifications (such as ISO 27001, SOC 2, or formal GDPR
          certification) unless independently obtained and explicitly published.
        </p>
      </section>

      <section>
        <h2>6. Storage, Security &amp; Retention</h2>
        <p>
          Data is isolated per institution using tenant identifiers and PostgreSQL Row Level Security
          policies. Private documents and scanned notices are accessed through authenticated, signed
          URLs rather than public buckets. Administrative actions and permission changes are logged.
        </p>
        <p>
          Records are retained while an institution’s agreement remains active and for any retention
          period required by educational, accounting, or legal obligations. When an institution ends
          service, data export and deletion workflows are handled in coordination with the institution’s
          authorized leadership.
        </p>
      </section>

      <section>
        <h2>7. Your Rights &amp; Data Requests</h2>
        <p>
          Depending on your jurisdiction and relationship to an institution, you may request access,
          correction, export, or deletion of personal data. Institutional users should first contact
          their institution administrator for routine academic record updates, or submit a formal
          request through our <Link href="/data-request">Data Deletion &amp; Correction Request</Link>{' '}
          page. To opt out of non-essential marketing emails, visit{' '}
          <Link href="/unsubscribe">Email Unsubscribe</Link>.
        </p>
      </section>

      <section>
        <h2>8. Updates to This Policy</h2>
        <p>
          We may update this Privacy Policy as ScopeOS evolves. Material changes will update the
          “Last updated” date shown above.
        </p>
      </section>
    </LegalPageShell>
  )
}
