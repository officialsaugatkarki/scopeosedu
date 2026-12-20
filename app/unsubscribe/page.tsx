import type { Metadata } from 'next'
import { LegalPageShell } from '@/components/public/legal-page-shell'
import { UnsubscribeForm } from '@/components/public/unsubscribe-form'

export const metadata: Metadata = {
  title: 'Email Unsubscribe | ScopeOS',
  description: 'Opt out of optional marketing or product-update emails from ScopeOS.',
}

export default async function UnsubscribePage({
  searchParams,
}: {
  searchParams: Promise<{ email?: string }>
}) {
  const params = await searchParams
  const initialEmail = typeof params.email === 'string' ? params.email.slice(0, 254) : ''

  return (
    <LegalPageShell
      eyebrow="Communication Preferences"
      title="Unsubscribe from marketing emails"
      summary="Opt out of optional ScopeOS marketing, outreach, and product announcement emails. Essential security, password recovery, and institutional account notices remain active."
    >
      <section>
        <h2>Update your email preference</h2>
        <UnsubscribeForm initialEmail={initialEmail} />
      </section>
    </LegalPageShell>
  )
}
