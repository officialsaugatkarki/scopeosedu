import 'server-only'
import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import { getSupabasePublicEnv } from '@/lib/supabase/env'

export async function tryCreateSupabaseServerClient() {
  const env = getSupabasePublicEnv()
  if (!env) {
    console.error(
      '[ScopeOS server] Supabase public environment variables are missing or invalid.'
    )
    return null
  }
  const store = await cookies()
  return createServerClient(env.url, env.anonKey, {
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
          // Ignored when called from a Server Component render where cookies are read-only
        }
      },
    },
  })
}

export async function createSupabaseServerClient() {
  const client = await tryCreateSupabaseServerClient()
  if (!client) {
    throw new Error(
      'Supabase server configuration is missing (NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_ANON_KEY).'
    )
  }
  return client
}
