'use client'

import { useEffect, useState } from 'react'
import { ArrowRight, ShieldCheck, X } from 'lucide-react'
import { createSupabaseBrowserClient } from '@/lib/supabase/client'
import { classifyThrownAuthError, mapSupabaseAuthError } from '@/lib/supabase/auth-errors'
import { ScopeOsLogo } from '@/components/public/scopeos-logo'

export function SignInModal({ onClose }: { onClose: () => void }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [mfaFactorId, setMfaFactorId] = useState('')
  const [mfaCode, setMfaCode] = useState('')
  const [mode, setMode] = useState<'login' | 'forgot' | 'mfa'>('login')
  const [error, setError] = useState('')
  const [info, setInfo] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setError('')
    setInfo('')
    try {
      const client = createSupabaseBrowserClient()
      if (mode === 'forgot') {
        const { error: resetErr } = await client.auth.resetPasswordForEmail(email.trim(), {
          redirectTo: `${window.location.origin}/auth/reset-password`,
        })
        await fetch('/api/auth/session-event', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ event: 'password_reset_request', email: email.trim() }),
        }).catch(() => {})
        if (resetErr) setError('Unable to send reset link. Please wait and try again.')
        else setInfo('If that email is registered, a password reset link has been sent.')
      } else if (mode === 'mfa') {
        const { data: challenge, error: chErr } = await client.auth.mfa.challenge({
          factorId: mfaFactorId,
        })
        if (chErr || !challenge) {
          setError('Could not initiate MFA challenge.')
        } else {
          const { error: verErr } = await client.auth.mfa.verify({
            factorId: mfaFactorId,
            challengeId: challenge.id,
            code: mfaCode.trim(),
          })
          if (verErr) setError('Invalid authenticator code.')
          else {
            await fetch('/api/auth/session-event', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ event: 'login_success', email: email.trim() }),
            }).catch(() => {})
            window.location.reload()
          }
        }
      } else {
        const { error: signErr } = await client.auth.signInWithPassword({
          email: email.trim(),
          password,
        })
        if (signErr) {
          await fetch('/api/auth/session-event', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ event: 'login_failed', email: email.trim() }),
          }).catch(() => {})
          setError(mapSupabaseAuthError(signErr))
        } else {
          const { data: aal } = await client.auth.mfa.getAuthenticatorAssuranceLevel()
          if (aal && aal.nextLevel === 'aal2' && aal.currentLevel !== 'aal2') {
            const { data: factors } = await client.auth.mfa.listFactors()
            const totp = factors?.totp?.[0]
            if (totp) {
              setMfaFactorId(totp.id)
              setMode('mfa')
              setBusy(false)
              return
            }
          }
          await fetch('/api/auth/session-event', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ event: 'login_success', email: email.trim() }),
          }).catch(() => {})
          window.location.reload()
        }
      }
    } catch (err) {
      setError(classifyThrownAuthError(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div
      className="modal-backdrop fixed inset-0 z-50 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <section
        className="login-panel relative w-full max-w-[420px] bg-white p-8"
        role="dialog"
        aria-modal="true"
        aria-labelledby="public-signin-title"
        onClick={e => e.stopPropagation()}
      >
        <button
          type="button"
          className="absolute right-4 top-4 inline-flex h-8 w-8 items-center justify-center rounded-md text-[#77757D] hover:bg-[#F3F1EC] hover:text-[#17171A] transition-colors"
          onClick={onClose}
          aria-label="Close sign in dialog"
        >
          <X size={16} />
        </button>

        <ScopeOsLogo compact />
        <p className="mt-5 font-mono text-[10px] font-medium tracking-[0.12em] text-[#77757D] uppercase">
          Secure Portal Access
        </p>
        <h2
          id="public-signin-title"
          className="mt-1.5 font-serif text-[32px] font-normal leading-tight tracking-[-0.02em] text-[#17171A]"
        >
          {mode === 'forgot'
            ? 'Reset password'
            : mode === 'mfa'
              ? 'Two-factor check'
              : 'Sign in to ScopeOS'}
        </h2>
        <p className="mt-2 text-[13.5px] leading-relaxed text-[#77757D]">
          {mode === 'forgot'
            ? 'Enter your institutional email address to receive a recovery link.'
            : mode === 'mfa'
              ? 'Enter the 6-digit verification code from your authenticator app.'
              : 'Institutional accounts are provisioned by your institution administration.'}
        </p>

        <form onSubmit={submit} className="mt-6 flex flex-col gap-4">
          {mode === 'mfa' ? (
            <div>
              <label htmlFor="signin-mfa" className="mb-1.5 block text-[12px] font-medium text-[#373737]">
                Authenticator code
              </label>
              <input
                id="signin-mfa"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                required
                value={mfaCode}
                onChange={e => setMfaCode(e.target.value)}
                placeholder="123456"
                className="w-full rounded-lg border border-[#D9D7DC] bg-white px-3.5 py-2.5 font-mono text-[15px] tracking-[0.2em] text-[#17171A] placeholder:text-[#A0A0A0] focus:border-[#29292D] focus:outline-none focus:ring-2 focus:ring-[#29292D]/15"
              />
            </div>
          ) : (
            <>
              <div>
                <label htmlFor="signin-email" className="mb-1.5 block text-[12px] font-medium text-[#373737]">
                  Email address
                </label>
                <input
                  id="signin-email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  placeholder="name@institution.edu"
                  className="w-full rounded-lg border border-[#D9D7DC] bg-white px-3.5 py-2.5 text-[13.5px] text-[#17171A] placeholder:text-[#A0A0A0] focus:border-[#29292D] focus:outline-none focus:ring-2 focus:ring-[#29292D]/15"
                />
              </div>
              {mode === 'login' && (
                <div>
                  <div className="mb-1.5 flex items-center justify-between">
                    <label htmlFor="signin-password" className="text-[12px] font-medium text-[#373737]">
                      Password
                    </label>
                    <button
                      type="button"
                      className="text-[12.5px] font-medium text-[#5D5B62] hover:text-[#17171A] transition-colors"
                      onClick={() => {
                        setMode('forgot')
                        setError('')
                        setInfo('')
                      }}
                    >
                      Forgot password?
                    </button>
                  </div>
                  <input
                    id="signin-password"
                    type="password"
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={e => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="w-full rounded-lg border border-[#D9D7DC] bg-white px-3.5 py-2.5 text-[13.5px] text-[#17171A] placeholder:text-[#A0A0A0] focus:border-[#29292D] focus:outline-none focus:ring-2 focus:ring-[#29292D]/15"
                  />
                </div>
              )}
            </>
          )}

          {error && (
            <p
              className="rounded-lg border border-[#EBD1D1] bg-[#FBF2F2] px-3 py-2 text-[12.5px] text-[#8E2E2E]"
              role="alert"
            >
              {error}
            </p>
          )}
          {info && (
            <p
              className="rounded-lg border border-[#D2E5DC] bg-[#F1F7F4] px-3 py-2 text-[12.5px] text-[#1E6347]"
              role="status"
            >
              {info}
            </p>
          )}

          <button
            type="submit"
            disabled={busy}
            className="mt-1 inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#17171A] px-4 py-2.5 text-[13.5px] font-medium text-white transition-colors hover:bg-[#29292D] disabled:opacity-60"
          >
            {busy
              ? 'Processing…'
              : mode === 'forgot'
                ? 'Send reset link'
                : mode === 'mfa'
                  ? 'Verify code'
                  : 'Sign in'}
            <ArrowRight size={14} />
          </button>

          {mode !== 'login' && (
            <button
              type="button"
              className="text-center text-[12.5px] font-medium text-[#77757D] hover:text-[#17171A] transition-colors"
              onClick={() => {
                setMode('login')
                setError('')
                setInfo('')
              }}
            >
              Back to sign in
            </button>
          )}
        </form>

        <p className="mt-6 flex items-start gap-2 border-t border-[#D9D7DC] pt-4 text-[11.5px] leading-relaxed text-[#77757D]">
          <ShieldCheck size={14} className="mt-0.5 shrink-0 text-[#17171A]" strokeWidth={1.6} />
          <span>
            No public institutional sign-up is offered. New institutions are provisioned by ScopeOS after verification.
          </span>
        </p>
      </section>
    </div>
  )
}
