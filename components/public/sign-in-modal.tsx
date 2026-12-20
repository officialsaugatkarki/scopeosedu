'use client'

import { useEffect, useState } from 'react'
import { ArrowRight, GraduationCap, ShieldCheck, X } from 'lucide-react'
import { createSupabaseBrowserClient } from '@/lib/supabase/client'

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
          setError(
            signErr.code === 'email_not_confirmed'
              ? 'Please confirm your email address before signing in.'
              : signErr.status === 429
                ? 'Too many attempts. Please wait and try again.'
                : signErr.code === 'invalid_credentials'
                  ? 'Invalid email or password.'
                  : 'Unable to sign in. Please try again.'
          )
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
    } catch {
      setError('Unable to connect. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0d1829]/60 p-4 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <section
        className="relative w-full max-w-[430px] rounded-2xl border border-[#dfe5ef] bg-white p-7 shadow-2xl"
        role="dialog"
        aria-modal="true"
        aria-labelledby="public-signin-title"
        onClick={e => e.stopPropagation()}
      >
        <button
          type="button"
          className="absolute right-4 top-4 inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#5f6b7e] hover:bg-[#f0f3f8] hover:text-[#101f38]"
          onClick={onClose}
          aria-label="Close sign in dialog"
        >
          <X size={18} />
        </button>

        <div className="mb-4 inline-flex h-11 w-11 items-center justify-center rounded-xl bg-[#ecf2fa] text-[#1b365d]">
          <GraduationCap size={22} />
        </div>
        <p className="text-[11px] font-semibold tracking-[0.09em] text-[#355d91] uppercase">
          ScopeOS · Secure Sign In
        </p>
        <h2
          id="public-signin-title"
          className="mt-1 text-[22px] font-bold tracking-[-0.02em] text-[#101f38]"
        >
          {mode === 'forgot'
            ? 'Reset password'
            : mode === 'mfa'
              ? 'Two-Factor Verification'
              : 'Sign in to your account'}
        </h2>
        <p className="mt-1.5 text-[13.5px] leading-relaxed text-[#5f6b7e]">
          {mode === 'forgot'
            ? 'Enter your institutional email address to receive a secure password recovery link.'
            : mode === 'mfa'
              ? 'Enter the 6-digit code from your authenticator app.'
              : 'Institutional accounts are provisioned and invited by your institution administration on ScopeOS.'}
        </p>

        <form onSubmit={submit} className="mt-5 flex flex-col gap-3.5">
          {mode === 'mfa' ? (
            <div>
              <label htmlFor="signin-mfa" className="mb-1.5 block text-[12.5px] font-semibold text-[#2d3748]">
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
                className="w-full rounded-xl border border-[#cfd7e6] bg-white px-3.5 py-2.5 text-[14px] text-[#101f38] placeholder:text-[#8b96a8] focus:border-[#1b365d]"
              />
            </div>
          ) : (
            <>
              <div>
                <label htmlFor="signin-email" className="mb-1.5 block text-[12.5px] font-semibold text-[#2d3748]">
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
                  className="w-full rounded-xl border border-[#cfd7e6] bg-white px-3.5 py-2.5 text-[14px] text-[#101f38] placeholder:text-[#8b96a8] focus:border-[#1b365d]"
                />
              </div>
              {mode === 'login' && (
                <div>
                  <div className="mb-1.5 flex items-center justify-between">
                    <label htmlFor="signin-password" className="text-[12.5px] font-semibold text-[#2d3748]">
                      Password
                    </label>
                    <button
                      type="button"
                      className="text-[12px] font-medium text-[#254879] hover:underline"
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
                    className="w-full rounded-xl border border-[#cfd7e6] bg-white px-3.5 py-2.5 text-[14px] text-[#101f38] placeholder:text-[#8b96a8] focus:border-[#1b365d]"
                  />
                </div>
              )}
            </>
          )}

          {error && (
            <p
              className="rounded-lg border border-[#f7c8c0] bg-[#fff1ee] px-3 py-2 text-[12.5px] text-[#b91c1c]"
              role="alert"
            >
              {error}
            </p>
          )}
          {info && (
            <p
              className="rounded-lg border border-[#c6f0dc] bg-[#ecfdf5] px-3 py-2 text-[12.5px] text-[#047857]"
              role="status"
            >
              {info}
            </p>
          )}

          <button
            type="submit"
            disabled={busy}
            className="mt-1 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#101f38] px-4 py-2.5 text-[14px] font-semibold text-white transition hover:bg-[#1b365d] disabled:opacity-60"
          >
            {busy
              ? 'Processing…'
              : mode === 'forgot'
                ? 'Send reset link'
                : mode === 'mfa'
                  ? 'Verify code'
                  : 'Sign in'}
            <ArrowRight size={15} />
          </button>

          {mode !== 'login' && (
            <button
              type="button"
              className="text-center text-[12.5px] font-medium text-[#254879] hover:underline"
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

        <p className="mt-5 flex items-start gap-2 border-t border-[#e7ecf3] pt-4 text-[12px] leading-relaxed text-[#5f6b7e]">
          <ShieldCheck size={15} className="mt-0.5 shrink-0 text-[#254879]" />
          <span>
            No public institutional sign-up is offered. New institutions are provisioned by ScopeOS
            after verification.
          </span>
        </p>
      </section>
    </div>
  )
}
