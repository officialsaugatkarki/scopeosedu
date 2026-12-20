'use client'

import { createBrowserClient } from '@supabase/ssr'
import { getSupabasePublicEnv, SupabaseConfigError } from '@/lib/supabase/env'

export function createSupabaseBrowserClient() {
  const env = getSupabasePublicEnv()
  if (!env) {
    throw new SupabaseConfigError()
  }
  return createBrowserClient(env.url, env.anonKey, {
    cookieOptions: {
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
    },
  })
}
