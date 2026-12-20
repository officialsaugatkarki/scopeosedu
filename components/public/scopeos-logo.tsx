export function ScopeOsLogo({
  theme = 'light',
  compact = false,
}: {
  theme?: 'light' | 'dark'
  compact?: boolean
}) {
  const fg = theme === 'dark' ? '#FFFFFF' : '#101F38'
  const sub = theme === 'dark' ? '#9CB0CE' : '#5F6B7E'
  const badgeBg = theme === 'dark' ? '#254879' : '#101F38'

  return (
    <span className="inline-flex items-center gap-2.5 select-none">
      <svg
        width="32"
        height="32"
        viewBox="0 0 32 32"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect width="32" height="32" rx="9" fill={badgeBg} />
        <path
          d="M16 7.5L24.5 11.75L16 16L7.5 11.75L16 7.5Z"
          stroke="#FFFFFF"
          strokeWidth="1.75"
          strokeLinejoin="round"
        />
        <path
          d="M10.5 14.25V19.6C10.5 21.15 12.96 22.75 16 22.75C19.04 22.75 21.5 21.15 21.5 19.6V14.25"
          stroke="#9FC0F2"
          strokeWidth="1.75"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="24.5" cy="18.25" r="1.5" fill="#9FC0F2" />
      </svg>
      {!compact && (
        <span className="flex flex-col leading-none">
          <span
            className="text-[16px] font-bold tracking-[-0.025em]"
            style={{ color: fg }}
          >
            ScopeOS
          </span>
          <span
            className="text-[10px] font-medium tracking-[0.06em] uppercase mt-0.5"
            style={{ color: sub }}
          >
            Education Platform
          </span>
        </span>
      )}
    </span>
  )
}
