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
          background: '#f6f7fa',
          fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
          color: '#161b26',
          padding: 20,
        }}
      >
        <section
          style={{
            width: '100%',
            maxWidth: 460,
            borderRadius: 16,
            border: '1px solid #dfe5ef',
            background: '#ffffff',
            padding: 28,
            textAlign: 'center',
          }}
        >
          <h1 style={{ margin: 0, fontSize: 22, color: '#101f38' }}>ScopeOS is temporarily unavailable</h1>
          <p style={{ marginTop: 10, fontSize: 14, color: '#4c566a', lineHeight: 1.55 }}>
            An unexpected server error occurred. Please retry in a moment.
          </p>
          {error.digest && (
            <p style={{ marginTop: 10, fontSize: 12, color: '#687385', fontFamily: 'monospace' }}>
              Reference: {error.digest}
            </p>
          )}
          <div style={{ marginTop: 20, display: 'flex', justifyContent: 'center', gap: 10 }}>
            <button
              type="button"
              onClick={reset}
              style={{
                borderRadius: 10,
                border: 0,
                background: '#101f38',
                color: '#ffffff',
                padding: '10px 18px',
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
