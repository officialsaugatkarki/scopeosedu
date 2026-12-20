import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'
import { getSupabasePublicEnv } from '@/lib/supabase/env'

export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request })
  const env = getSupabasePublicEnv()

  if (!env) {
    console.error(
      '[ScopeOS proxy] Supabase public environment variables are missing or invalid. Passing request through without session refresh.'
    )
    return response
  }

  try {
    const supabase = createServerClient(env.url, env.anonKey, {
      cookieOptions: {
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        httpOnly: true,
      },
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: cookiesToSet => {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
          response = NextResponse.next({ request })
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options)
          )
        },
      },
    })
    await supabase.auth.getUser()
  } catch (err) {
    console.error(
      '[ScopeOS proxy] Session refresh failed:',
      err instanceof Error ? err.name : 'UnknownError'
    )
  }

  return response
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
}
