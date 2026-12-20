export type SupabasePublicEnv = {
  url: string
  anonKey: string
  keyKind: 'publishable' | 'anon_jwt' | 'unknown'
}

export class SupabaseConfigError extends Error {
  readonly code = 'SUPABASE_NOT_CONFIGURED'
  constructor(message = 'Authentication service is not configured on this deployment.') {
    super(message)
    this.name = 'SupabaseConfigError'
  }
}

export function getSupabasePublicEnvDiagnostics(): {
  hasUrl: boolean
  urlValid: boolean
  hasKey: boolean
  keyKind: 'publishable' | 'anon_jwt' | 'unknown' | 'missing'
} {
  const rawUrl = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? '').trim()
  let urlValid = false
  if (rawUrl) {
    try {
      const parsed = new URL(rawUrl)
      urlValid = parsed.protocol === 'https:' || parsed.protocol === 'http:'
    } catch {
      urlValid = false
    }
  }

  // Direct property accesses so Next.js statically inlines them into browser bundles
  const rawKey = (
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ??
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY ??
    ''
  ).trim()

  let keyKind: 'publishable' | 'anon_jwt' | 'unknown' | 'missing' = 'missing'
  if (rawKey) {
    if (rawKey.startsWith('sb_publishable_')) keyKind = 'publishable'
    else if (rawKey.split('.').length === 3) keyKind = 'anon_jwt'
    else keyKind = 'unknown'
  }

  return {
    hasUrl: Boolean(rawUrl),
    urlValid,
    hasKey: Boolean(rawKey),
    keyKind,
  }
}

export function getSupabasePublicEnv(): SupabasePublicEnv | null {
  const rawUrl = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? '').trim()
  const rawKey = (
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ??
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY ??
    ''
  ).trim()

  if (!rawUrl || !rawKey) return null

  try {
    const parsed = new URL(rawUrl)
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null
  } catch {
    return null
  }

  const keyKind: SupabasePublicEnv['keyKind'] = rawKey.startsWith('sb_publishable_')
    ? 'publishable'
    : rawKey.split('.').length === 3
      ? 'anon_jwt'
      : 'unknown'

  return { url: rawUrl, anonKey: rawKey, keyKind }
}
