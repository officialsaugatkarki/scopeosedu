'use client'

import { useEffect } from 'react'

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  useEffect(() => {
    console.error('[ScopeOS global error boundary]', error.digest ?? 'no-digest')
  }, [error])

  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          minHeight: '100vh',
          display: 'grid',
          placeItems: 'center',
          background: 'linear-gradient(135deg, #f8f7f5 0%, #eeedf0 55%, #e7e6e8 100%)',
          fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
          color: '#17171A',
          padding: 20,
        }}
      >
        <section
          style={{
            width: '100%',
            maxWidth: 460,
            borderRadius: 26,
            border: '1px solid rgba(255,255,255,0.88)',
            background: 'rgba(255,255,255,0.82)',
            backdropFilter: 'blur(20px)',
            padding: 32,
            textAlign: 'center',
            boxShadow: '0 20px 56px rgba(23,23,26,0.1)',
          }}
        >
          <p
            style={{
              margin: 0,
              fontSize: 11.5,
              letterSpacing: '0.12em',
              textTransform: 'uppercase',
              color: '#77757D',
              fontWeight: 600,
            }}
          >
            Service Interruption
          </p>
          <h1
            style={{
              margin: '10px 0 0',
              fontSize: 28,
              fontWeight: 650,
              letterSpacing: '-0.025em',
              color: '#17171A',
            }}
          >
            ScopeOS is temporarily unavailable
          </h1>
          <p style={{ marginTop: 10, fontSize: 15, color: '#77757D', lineHeight: 1.55 }}>
            An unexpected server error occurred. Please retry in a moment.
          </p>
          {error.digest && (
            <p style={{ marginTop: 14, fontSize: 12, color: '#77757D', fontFamily: 'monospace' }}>
              Reference: {error.digest}
            </p>
          )}
          <div style={{ marginTop: 24, display: 'flex', justifyContent: 'center', gap: 10 }}>
            <button
              type="button"
              onClick={reset}
              style={{
                borderRadius: 999,
                border: 0,
                background: '#17171A',
                color: '#FFFFFF',
                padding: '10px 22px',
                fontSize: 14,
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              Retry
            </button>
          </div>
        </section>
      </body>
    </html>
  )
}
