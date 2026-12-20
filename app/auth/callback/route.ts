import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import { NextRequest, NextResponse } from 'next/server'
import { getSupabasePublicEnv } from '@/lib/supabase/env'

export async function GET(request: NextRequest) {
  const env = getSupabasePublicEnv()
  if (!env) {
    return NextResponse.redirect(new URL('/?confirmation=unavailable', request.url))
  }

  const code = request.nextUrl.searchParams.get('code')
  if (code) {
    try {
      const store = await cookies()
      const supabase = createServerClient(env.url, env.anonKey, {
        cookieOptions: {
          secure: process.env.NODE_ENV === 'production',
          sameSite: 'lax',
          httpOnly: true,
        },
        cookies: {
          getAll: () => store.getAll(),
          setAll: items => {
            try {
              items.forEach(({ name, value, options }) => store.set(name, value, options))
            } catch {
              // Ignore read-only cookie errors
            }
          },
        },
      })
      const { error } = await supabase.auth.exchangeCodeForSession(code)
      if (!error) return NextResponse.redirect(new URL('/', request.url))
    } catch (err) {
      console.error(
        '[ScopeOS auth callback] Session exchange failed:',
        err instanceof Error ? err.name : 'UnknownError'
      )
    }
  }
  return NextResponse.redirect(new URL('/?confirmation=failed', request.url))
}
