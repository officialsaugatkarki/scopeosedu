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
  themeColor: '#F6F7FA',
  colorScheme: 'light',
}

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className="bg-background">
      <body className="font-sans antialiased">
        <ToastProvider>
          {children}
          <CookieConsentManager />
        </ToastProvider>
      </body>
    </html>
  )
}
