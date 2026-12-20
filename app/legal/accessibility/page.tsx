import type { Metadata } from 'next'
import Link from 'next/link'
import { LegalPageShell } from '@/components/public/legal-page-shell'

export const metadata: Metadata = {
  title: 'Accessibility Statement | ScopeOS',
  description: 'ScopeOS accessibility standards, keyboard support, contrast goals, and feedback process.',
}

export default function AccessibilityPage() {
  return (
    <LegalPageShell
      eyebrow="Legal · Accessibility"
      title="Accessibility Statement"
      summary="ScopeOS aims to make institutional education workflows usable across desktops, tablets, phones, keyboards, and assistive technologies."
    >
      <section>
        <h2>1. Target Standard</h2>
        <p>
          We design and test ScopeOS with the goal of aligning with <strong>WCAG 2.2 Level AA</strong>{' '}
          guidelines where applicable across public pages and core institutional workflows. We do not
          claim third-party accessibility certification unless independently audited.
        </p>
      </section>

      <section>
        <h2>2. Accessibility Measures Implemented</h2>
        <ul>
          <li><strong>Semantic structure:</strong> Proper HTML landmarks (<code>header</code>, <code>nav</code>, <code>main</code>, <code>footer</code>), heading hierarchy, and list semantics.</li>
          <li><strong>Skip navigation:</strong> A keyboard-accessible “Skip to main content” link appears at the top of the page when focused.</li>
          <li><strong>Keyboard &amp; focus support:</strong> Visible focus outlines on buttons, links, and form controls, plus Escape-to-close support on dialogs and drawers.</li>
          <li><strong>Labels &amp; alternative text:</strong> Explicit form labels, ARIA attributes on icon-only controls, dialogs, and FAQ accordions, and descriptive alternative text on previews.</li>
          <li><strong>Color contrast:</strong> High-contrast navy-on-white and slate-on-white color tokens designed for legibility across desktop and mobile screens.</li>
          <li><strong>Responsive touch layouts:</strong> Scrollable tables, collapsible mobile navigation drawers, and adaptable forms tested across narrow and wide viewports.</li>
        </ul>
      </section>

      <section>
        <h2>3. Reporting an Accessibility Barrier</h2>
        <p>
          If you encounter difficulty using any part of ScopeOS with a keyboard, screen reader, or
          mobile device, please email <a href="mailto:hello@scopeos.com.np">hello@scopeos.com.np</a>{' '}
          with the page URL, device/browser details, and a short description of the barrier. You may
          also review our <Link href="/legal/privacy">Privacy Policy</Link>.
        </p>
      </section>
    </LegalPageShell>
  )
}
