import Link from 'next/link'

export default function NotFound() {
  return (
    <div className="min-h-screen scopeos-glass-bg flex items-center justify-center p-5">
      <section className="glass-readable w-full max-w-[440px] rounded-[26px] p-9 text-center">
        <p className="font-mono text-[11.5px] font-medium tracking-[0.14em] text-[#77757D] uppercase">
          404 · Not Found
        </p>
        <h1 className="mt-3 text-[34px] font-semibold leading-none tracking-[-0.03em] text-[#17171A]">
          Page not found
        </h1>
        <p className="mt-3 text-[15px] leading-relaxed text-[#77757D]">
          The page you requested does not exist or may have been moved.
        </p>
        <Link
          href="/"
          className="mt-7 inline-flex items-center justify-center rounded-full bg-[#17171A] px-6 py-2.5 text-[14px] font-semibold text-white hover:bg-[#29292D] transition-colors"
        >
          Return to ScopeOS
        </Link>
      </section>
    </div>
  )
}
