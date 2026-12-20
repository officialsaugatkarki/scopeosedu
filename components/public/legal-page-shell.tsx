import Link from 'next/link'
import { ArrowLeft, ShieldCheck } from 'lucide-react'
import { ScopeOsLogo } from '@/components/public/scopeos-logo'

export function LegalPageShell({
  eyebrow,
  title,
  summary,
  lastUpdated = 'December 20, 2026',
  children,
}: {
  eyebrow: string
  title: string
  summary: string
  lastUpdated?: string
  children: React.ReactNode
}) {
  return (
    <div className="min-h-screen scopeos-glass-bg text-[#17171A]">
      <header className="sticky top-0 z-30 px-4 pt-3">
        <div className="glass-panel mx-auto flex h-[60px] max-w-5xl items-center justify-between rounded-[22px] px-5">
          <Link href="/" className="focus-visible:outline-2 focus-visible:outline-[#29292D]">
            <ScopeOsLogo />
          </Link>
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E9E7E1] bg-white px-3 py-1.5 text-[12.5px] font-medium text-[#171717] hover:bg-[#F3F1EC] transition-colors"
          >
            <ArrowLeft size={13} /> Back to home
          </Link>
        </div>
      </header>

      <main id="main-content" className="mx-auto max-w-3xl px-5 py-14">
        <div className="glass-readable rounded-[26px] p-8 sm:p-12">
          <p className="font-mono text-[10.5px] font-medium tracking-[0.12em] text-[#777777] uppercase">
            {eyebrow}
          </p>
          <h1 className="mt-2 font-serif text-[36px] sm:text-[44px] font-normal leading-[1.08] tracking-[-0.02em] text-[#171717]">
            {title}
          </h1>
          <p className="mt-3 text-[15px] leading-relaxed text-[#777777]">{summary}</p>

          <div className="mt-6 flex flex-wrap items-center gap-3 border-b border-[#E9E7E1] pb-6 text-[12px] text-[#777777]">
            <span>Last updated: <strong className="font-medium text-[#171717]">{lastUpdated}</strong></span>
            <span aria-hidden="true">·</span>
            <span>Operator: <strong className="font-medium text-[#171717]">ScopeOS</strong> (scopeos.com.np)</span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1 text-[#29292D]">
              <ShieldCheck size={13} strokeWidth={1.6} /> Jurisdiction review recommended prior to live rollout
            </span>
          </div>

          <article className="mt-8 space-y-8 text-[15px] leading-[1.75] text-[#29292D] [&_h2]:text-[22px] [&_h2]:font-semibold [&_h2]:tracking-[-0.02em] [&_h2]:text-[#17171A] [&_h2]:mb-2 [&_h3]:text-[16px] [&_h3]:font-semibold [&_h3]:text-[#17171A] [&_h3]:mb-1.5 [&_ul]:list-disc [&_ul]:pl-5 [&_ul]:space-y-1.5 [&_a]:text-[#17171A] [&_a]:underline [&_a]:decoration-[#D9D7DC] [&_a]:underline-offset-2 hover:[&_a]:decoration-[#17171A]">
            {children}
          </article>
        </div>

        <footer className="mt-8 flex flex-wrap items-center justify-between gap-4 border-t border-[#E9E7E1] pt-6 text-[12px] text-[#777777]">
          <p>© {new Date().getFullYear()} ScopeOS · Education Management Platform</p>
          <nav aria-label="Legal navigation" className="flex flex-wrap gap-x-4 gap-y-2">
            <Link href="/legal/privacy" className="hover:text-[#171717] hover:underline">Privacy</Link>
            <Link href="/legal/terms" className="hover:text-[#171717] hover:underline">Terms</Link>
            <Link href="/legal/cookies" className="hover:text-[#171717] hover:underline">Cookies</Link>
            <Link href="/legal/refund" className="hover:text-[#171717] hover:underline">Refunds</Link>
            <Link href="/legal/accessibility" className="hover:text-[#171717] hover:underline">Accessibility</Link>
            <Link href="/data-request" className="hover:text-[#171717] hover:underline">Data Request</Link>
            <Link href="/unsubscribe" className="hover:text-[#171717] hover:underline">Unsubscribe</Link>
          </nav>
        </footer>
      </main>
    </div>
  )
}
