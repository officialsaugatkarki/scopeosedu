import type { Metadata } from 'next'
import Link from 'next/link'
import { LegalPageShell } from '@/components/public/legal-page-shell'

export const metadata: Metadata = {
  title: 'Cookie Policy | ScopeOS',
  description: 'Clear explanation of essential session cookies and optional analytics preferences on ScopeOS.',
}

export default function CookiePolicyPage() {
  return (
    <LegalPageShell
      eyebrow="Legal · Cookies"
      title="Cookie Policy"
      summary="ScopeOS keeps cookies minimal: strictly essential session cookies keep your account secure, while optional aggregated analytics stay disabled unless you opt in."
    >
      <section>
        <h2>1. Essential Cookies &amp; Local Storage</h2>
        <p>These are strictly required for ScopeOS to function securely and cannot be disabled:</p>
        <ul>
          <li><strong>Authentication session cookies (Supabase Auth):</strong> Maintain your signed-in session, support token refresh, and enforce secure HTTP cookie flags in production.</li>
          <li><strong>Cookie consent preference (<code>scopeos_cookie_consent_v1</code>):</strong> Stored in your browser’s local storage to remember whether you opted in to optional analytics.</li>
        </ul>
      </section>

      <section>
        <h2>2. Optional Analytics (Opt-In Only)</h2>
        <p>
          If you explicitly click <strong>Accept analytics</strong> or enable the toggle inside our
          cookie preference banner, ScopeOS loads <strong>Vercel Analytics</strong> to collect
          aggregated, privacy-conscious page-view metrics to monitor site performance. If you select{' '}
          <strong>Essential only</strong> or ignore the banner, optional analytics remain off.
        </p>
      </section>

      <section>
        <h2>3. Advertising &amp; Cross-Site Tracking</h2>
        <p>
          ScopeOS does <strong>not</strong> use third-party advertising pixels, behavioral tracking
          cookies, or cross-site retargeting tools.
        </p>
      </section>

      <section>
        <h2>4. Managing Your Preferences</h2>
        <p>
          You can update your preference at any time using the <strong>Manage cookie preferences</strong>{' '}
          button in the footer of the ScopeOS homepage, or by clearing site data in your browser
          settings. For privacy requests, see our <Link href="/legal/privacy">Privacy Policy</Link> or{' '}
          <Link href="/data-request">Data Deletion Request</Link> page.
        </p>
      </section>
    </LegalPageShell>
  )
}
