'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { KeyRound, ShieldCheck, UserCheck, X } from 'lucide-react'
import { createSupabaseBrowserClient } from '@/lib/supabase/client'
import { updateOwnProfile } from '@/app/account-actions'
import { PrivateFileUpload } from '@/components/private-file-upload'
import { useAutoDismiss } from '@/components/ui/toast-system'
import type { UserProfile } from '@/lib/erp-types'

export function AccountSecurityModal({
  institutionId,
  email,
  roleLabel,
  profile,
  onClose,
}: {
  institutionId: string | null
  email: string
  roleLabel: string
  profile: UserProfile | null
  onClose: () => void
}) {
  const router = useRouter()
  const [tab, setTab] = useState<'profile' | 'password' | 'mfa'>('profile')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')
  useAutoDismiss(msg, () => setMsg(''), 'success')
  useAutoDismiss(err, () => setErr(''), 'error')
  const [avatarFileId, setAvatarFileId] = useState(profile?.avatar_file_id ?? '')

  // Password change
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')

  // MFA enrollment
  const [qrUri, setQrUri] = useState('')
  const [factorId, setFactorId] = useState('')
  const [mfaCode, setMfaCode] = useState('')

  async function saveProfile(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!institutionId || busy) return
    setBusy(true)
    setErr('')
    setMsg('')
    const fd = new FormData(e.currentTarget)
    if (avatarFileId) fd.set('avatarFileId', avatarFileId)
    const res = await updateOwnProfile(institutionId, fd)
    setBusy(false)
    if (res.error) setErr(res.error)
    else {
      setMsg('Profile updated.')
      router.refresh()
    }
  }

  async function changePassword(e: React.FormEvent) {
    e.preventDefault()
    if (newPassword.length < 8) return setErr('Password must be at least 8 characters.')
    if (newPassword !== confirmPassword) return setErr('Passwords do not match.')
    setBusy(true)
    setErr('')
    setMsg('')
    try {
      const client = createSupabaseBrowserClient()
      const { error } = await client.auth.updateUser({ password: newPassword })
      if (error) setErr(error.message || 'Password could not be updated.')
      else {
        await fetch('/api/auth/session-event', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ event: 'password_changed', institutionId }),
        }).catch(() => {})
        setNewPassword('')
        setConfirmPassword('')
        setMsg('Password changed successfully.')
      }
    } catch {
      setErr('Unable to update password.')
    } finally {
      setBusy(false)
    }
  }

  async function startMfaEnroll() {
    setBusy(true)
    setErr('')
    setMsg('')
    try {
      const client = createSupabaseBrowserClient()
      const { data, error } = await client.auth.mfa.enroll({ factorType: 'totp', friendlyName: 'ScopeOS Authenticator' })
      if (error || !data) setErr(error?.message || 'Could not start MFA enrollment.')
      else {
        setFactorId(data.id)
        setQrUri(data.totp.qr_code)
      }
    } catch {
      setErr('MFA enrollment failed.')
    } finally {
      setBusy(false)
    }
  }

  async function verifyMfaEnroll(e: React.FormEvent) {
    e.preventDefault()
    if (!factorId || mfaCode.length < 6) return
    setBusy(true)
    setErr('')
    try {
      const client = createSupabaseBrowserClient()
      const { data: challenge, error: chErr } = await client.auth.mfa.challenge({ factorId })
      if (chErr || !challenge) {
        setErr(chErr?.message || 'Challenge failed.')
        setBusy(false)
        return
      }
      const { error: verErr } = await client.auth.mfa.verify({
        factorId,
        challengeId: challenge.id,
        code: mfaCode.trim(),
      })
      if (verErr) setErr('Invalid verification code.')
      else {
        await fetch('/api/auth/session-event', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ event: 'mfa_enrolled', institutionId }),
        }).catch(() => {})
        setQrUri('')
        setFactorId('')
        setMfaCode('')
        setMsg('Multi-factor authentication (TOTP) enabled on your account.')
        router.refresh()
      }
    } catch {
      setErr('Verification error.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="modal-backdrop" onClick={() => !busy && onClose()}>
      <section className="admission-dialog" role="dialog" aria-modal="true" onClick={e => e.stopPropagation()}>
        <button type="button" className="icon-button close" onClick={onClose} disabled={busy}>
          <X size={18} />
        </button>
        <p className="eyebrow">ACCOUNT &amp; SECURITY</p>
        <h2>{roleLabel}</h2>
        <p className="login-copy">
          Signed in as <strong>{email}</strong>
          {profile?.last_login_at ? ` · Last login: ${profile.last_login_at.slice(0, 16).replace('T', ' ')}` : ''}
        </p>

        <div className="saas-segmented-tabs" style={{ marginBottom: 16 }}>
          <button
            type="button"
            className={`saas-segmented-tab ${tab === 'profile' ? 'active' : ''}`}
            onClick={() => { setTab('profile'); setErr(''); setMsg('') }}
          >
            <UserCheck size={14} /> Profile
          </button>
          <button
            type="button"
            className={`saas-segmented-tab ${tab === 'password' ? 'active' : ''}`}
            onClick={() => { setTab('password'); setErr(''); setMsg('') }}
          >
            <KeyRound size={14} /> Change password
          </button>
          <button
            type="button"
            className={`saas-segmented-tab ${tab === 'mfa' ? 'active' : ''}`}
            onClick={() => { setTab('mfa'); setErr(''); setMsg('') }}
          >
            <ShieldCheck size={14} /> Two-Factor MFA
          </button>
        </div>

        {tab === 'profile' && (
          <form className="admission-form" onSubmit={saveProfile}>
            <div className="admission-fields">
              <label className="field-wide">
                Full name
                <input name="fullName" required maxLength={150} defaultValue={profile?.full_name ?? ''} />
              </label>
              <label className="field-wide">
                Phone number
                <input name="phone" type="tel" maxLength={40} defaultValue={profile?.phone ?? ''} />
              </label>
              {institutionId && (
                <div className="field-wide">
                  <PrivateFileUpload
                    institutionId={institutionId}
                    entityType="profile_avatar"
                    accept="image/jpeg,image/png,image/webp"
                    label="Upload profile photo"
                    onUploaded={({ fileId }) => setAvatarFileId(fileId)}
                  />
                </div>
              )}
            </div>
            {err && <p className="form-error">{err}</p>}
            {msg && <p className="admission-message">{msg}</p>}
            <div className="dialog-actions">
              <button type="button" className="outline-button" onClick={onClose}>Close</button>
              <button type="submit" className="primary-button" disabled={busy || !institutionId}>
                {busy ? 'Saving…' : 'Save profile'}
              </button>
            </div>
          </form>
        )}

        {tab === 'password' && (
          <form className="admission-form" onSubmit={changePassword}>
            <div className="admission-fields">
              <label className="field-wide">
                New password
                <input
                  type="password"
                  required
                  minLength={8}
                  value={newPassword}
                  onChange={e => setNewPassword(e.target.value)}
                  placeholder="At least 8 characters"
                />
              </label>
              <label className="field-wide">
                Confirm new password
                <input
                  type="password"
                  required
                  minLength={8}
                  value={confirmPassword}
                  onChange={e => setConfirmPassword(e.target.value)}
                />
              </label>
            </div>
            {err && <p className="form-error">{err}</p>}
            {msg && <p className="admission-message">{msg}</p>}
            <div className="dialog-actions">
              <button type="button" className="outline-button" onClick={onClose}>Close</button>
              <button type="submit" className="primary-button" disabled={busy}>
                {busy ? 'Updating…' : 'Update password'}
              </button>
            </div>
          </form>
        )}

        {tab === 'mfa' && (
          <div className="admission-form">
            <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 12 }}>
              Privileged accounts (Super Admin, College Admin, Accounts Admin) should enable Time-Based One-Time Password (TOTP) MFA.
              Current status: <strong>{profile?.mfa_enabled ? 'Enabled' : 'Not enrolled'}</strong>
            </p>
            {!qrUri ? (
              <button type="button" className="primary-button" onClick={startMfaEnroll} disabled={busy}>
                <ShieldCheck size={14} /> {profile?.mfa_enabled ? 'Add another authenticator' : 'Set up Authenticator TOTP'}
              </button>
            ) : (
              <form onSubmit={verifyMfaEnroll} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div style={{ background: '#fff', padding: 12, borderRadius: 12, width: 'fit-content', border: '1px solid var(--border-soft)' }}>
                  <img src={qrUri} alt="Scan QR code with authenticator app" width={160} height={160} />
                </div>
                <label>
                  6-digit verification code
                  <input
                    value={mfaCode}
                    onChange={e => setMfaCode(e.target.value)}
                    placeholder="123456"
                    maxLength={8}
                    required
                  />
                </label>
                <button type="submit" className="primary-button" disabled={busy}>
                  Verify &amp; activate MFA
                </button>
              </form>
            )}
            {err && <p className="form-error">{err}</p>}
            {msg && <p className="admission-message">{msg}</p>}
          </div>
        )}
      </section>
    </div>
  )
}
