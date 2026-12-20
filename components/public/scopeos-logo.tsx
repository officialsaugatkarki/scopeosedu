export function ScopeOsLogo({
  theme = 'light',
  compact = false,
}: {
  theme?: 'light' | 'dark'
  compact?: boolean
}) {
  const fg = theme === 'dark' ? '#FFFFFF' : '#17171A'
  const sub = theme === 'dark' ? '#B5B3BA' : '#77757D'
  const markBg = theme === 'dark' ? '#FFFFFF' : '#17171A'
  const markStroke = theme === 'dark' ? '#17171A' : '#FFFFFF'
  const markAccent = theme === 'dark' ? '#77757D' : '#D9D7DC'

  return (
    <span className="inline-flex items-center gap-2.5 select-none">
      <svg
        width="30"
        height="30"
        viewBox="0 0 30 30"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect width="30" height="30" rx="9" fill={markBg} />
        <path
          d="M15 7L23 11L15 15L7 11L15 7Z"
          stroke={markStroke}
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
        <path
          d="M10.2 13.6V18.6C10.2 20 12.35 21.4 15 21.4C17.65 21.4 19.8 20 19.8 18.6V13.6"
          stroke={markAccent}
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="23" cy="17.2" r="1.4" fill={markAccent} />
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
            className="text-[9.5px] font-semibold tracking-[0.11em] uppercase mt-[2px]"
            style={{ color: sub }}
          >
            Education Platform
          </span>
        </span>
      )}
    </span>
  )
}
