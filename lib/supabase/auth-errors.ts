import { SupabaseConfigError } from './env'

export type AuthErrorLike = {
  code?: string
  status?: number
  message?: string
  name?: string
}

export function mapSupabaseAuthError(err: AuthErrorLike | null | undefined): string {
  if (!err) return 'Unable to sign in. Please try again.'

  const code = (err.code ?? '').toLowerCase()
  const msg = (err.message ?? '').toLowerCase()
  const status = err.status ?? 0

  if (code === 'invalid_credentials' || msg.includes('invalid login credentials')) {
    return 'Invalid email or password.'
  }
  if (code === 'email_not_confirmed' || msg.includes('email not confirmed')) {
    return 'Please confirm your email address before signing in.'
  }
  if (code === 'user_banned' || msg.includes('banned') || msg.includes('disabled')) {
    return 'This account has been disabled. Contact your institution administrator.'
  }
  if (status === 429 || code === 'over_request_rate_limit' || code === 'over_email_send_rate_limit') {
    return 'Too many attempts. Please wait a moment and try again.'
  }
  if (code === 'session_expired' || code === 'session_not_found') {
    return 'Your session has expired. Please sign in again.'
  }
  if (status === 401 && msg.includes('api key')) {
    return 'Authentication API key configuration is invalid on this deployment.'
  }
  if (status >= 500) {
    return 'Authentication service is temporarily unavailable. Please try again shortly.'
  }
  if (err.name === 'AuthRetryableFetchError' || msg.includes('failed to fetch') || msg.includes('network')) {
    return 'Network error reaching the authentication service. Check your connection and try again.'
  }
  return 'Unable to sign in. Please try again.'
}

export function classifyThrownAuthError(err: unknown): string {
  if (
    err instanceof SupabaseConfigError ||
    (err instanceof Error && err.name === 'SupabaseConfigError')
  ) {
    return 'Authentication service is not configured on this deployment. An administrator must configure Supabase environment variables.'
  }

  if (err instanceof TypeError && /fetch|network/i.test(err.message)) {
    return 'Network error reaching the authentication service. Check your internet connection or try again.'
  }

  if (err instanceof Error && /url and key are required/i.test(err.message)) {
    return 'Authentication service is not configured on this deployment. An administrator must configure Supabase environment variables.'
  }

  return 'Unable to reach the authentication service. Please try again.'
}
