'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowRight, GraduationCap, ShieldCheck } from 'lucide-react'
import { createSupabaseBrowserClient } from '@/lib/supabase/client'
import { classifyThrownAuthError } from '@/lib/supabase/auth-errors'

export default function ResetPasswordPage() {
  const router = useRouter()
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [done, setDone] = useState(false)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (password.length < 8) {
      setError('Password must be at least 8 characters.')
      return
    }
    if (password !== confirm) {
      setError('Passwords do not match.')
      return
    }
    setBusy(true)
    setError('')
    try {
      const client = createSupabaseBrowserClient()
      const { error: updateErr } = await client.auth.updateUser({ password })
      if (updateErr) {
        setError(updateErr.message || 'Could not update password. Your reset link may have expired.')
      } else {
        await fetch('/api/auth/session-event', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ event: 'password_changed' }),
        }).catch(() => {})
        setDone(true)
      }
    } catch (err) {
      setError(classifyThrownAuthError(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="min-h-screen bg-[#F7F6F4] flex items-center justify-center p-5">
      <section className="login-panel relative w-full max-w-[420px] bg-white p-8">
        <div className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-[#D9D7DC] bg-[#EEEDEF] text-[#17171A] mb-4">
          <GraduationCap size={20} strokeWidth={1.6} />
        </div>
        <p className="font-mono text-[10px] font-medium tracking-[0.12em] uppercase text-[#777777]">ScopeOS · Account Recovery</p>
        <h2 className="mt-1.5">{done ? 'Password updated' : 'Set a new password'}</h2>
        <p className="login-copy">
          {done
            ? 'Your institutional account password has been updated securely.'
            : 'Choose a strong password of at least 8 characters for your ScopeOS account.'}
        </p>

        {done ? (
          <button type="button" className="primary-button login-button" onClick={() => router.push('/')}>
            Return to ScopeOS <ArrowRight size={15} />
          </button>
        ) : (
          <form onSubmit={submit} className="login-form">
            <label htmlFor="new-pw">New password</label>
            <input
              id="new-pw"
              type="password"
              required
              minLength={8}
              value={password}
              onChange={e => setPassword(e.target.value)}
              placeholder="Minimum 8 characters"
            />
            <label htmlFor="confirm-pw">Confirm password</label>
            <input
              id="confirm-pw"
              type="password"
              required
              minLength={8}
              value={confirm}
              onChange={e => setConfirm(e.target.value)}
              placeholder="Re-enter password"
            />
            {error && (
              <p className="form-error" role="alert">
                {error}
              </p>
            )}
            <button type="submit" className="primary-button login-button" disabled={busy}>
              {busy ? 'Updating…' : 'Update password'} <ArrowRight size={15} />
            </button>
          </form>
        )}
        <p className="login-note">
          <ShieldCheck size={14} /> Protected by Supabase Auth &amp; institutional RBAC.
        </p>
      </section>
    </div>
  )
}
