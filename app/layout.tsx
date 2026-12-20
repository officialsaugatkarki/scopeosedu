import type { Metadata, Viewport } from 'next'
import './globals.css'
import { ToastProvider } from '@/components/ui/toast-system'
import { CookieConsentManager } from '@/components/public/cookie-consent-banner'

export const metadata: Metadata = {
  title: 'ScopeOS | Education Management Platform',
  description: 'ScopeOS (https://scopeos.com.np) — a secure, connected education management platform for institutional administration, academics, and operations.',
  metadataBase: new URL('https://scopeos.com.np'),
}

export const viewport: Viewport = {
  themeColor: '#EEEDEF',
  colorScheme: 'light',
}

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className="bg-background">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500&family=Instrument+Serif:ital@0;1&family=Inter:wght@400;500;600;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="font-sans antialiased bg-[#EEEDEF] text-[#17171A] selection:bg-[#17171A] selection:text-white">
        <ToastProvider>
          {children}
          <CookieConsentManager />
        </ToastProvider>
      </body>
    </html>
  )
}
