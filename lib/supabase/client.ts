'use client'

import { createBrowserClient } from '@supabase/ssr'
import { getSupabasePublicEnv } from '@/lib/supabase/env'

export function createSupabaseBrowserClient() {
  const env = getSupabasePublicEnv()
  if (!env) {
    throw new Error('Authentication service is not configured on this deployment.')
  }
  return createBrowserClient(env.url, env.anonKey, {
    cookieOptions: {
      secure: process.env.NODE_ENV === 'production',
    },
  })
}
