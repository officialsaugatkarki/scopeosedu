'use client'

import { useState } from 'react'
import { CheckCircle2, MailX } from 'lucide-react'
import { submitEmailUnsubscribe } from '@/app/public-actions'
import { useToast } from '@/components/ui/toast-system'

export function UnsubscribeForm({ initialEmail = '' }: { initialEmail?: string }) {
  const { showToast } = useToast()
  const [email, setEmail] = useState(initialEmail)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [doneMsg, setDoneMsg] = useState('')

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setBusy(true)
    setError('')
    const form = new FormData(e.currentTarget)
    form.set('email', email)
    try {
      const res = await submitEmailUnsubscribe(form)
      if (!res.ok) {
        setError(res.message)
        showToast(res.message, 'error')
      } else {
        setDoneMsg(res.message)
        showToast('Email preference updated.', 'success')
      }
    } catch {
      const msg = 'Unable to connect right now. Please try again.'
      setError(msg)
      showToast(msg, 'error')
    } finally {
      setBusy(false)
    }
  }

  if (doneMsg) {
    return (
      <div className="rounded-xl border border-[#CDE0D4] bg-[#EFF5F1] p-5 text-[#23533C]">
        <div className="flex items-start gap-3">
          <CheckCircle2 size={20} className="mt-0.5 shrink-0" />
          <p className="text-[13.5px] font-medium">{doneMsg}</p>
        </div>
      </div>
    )
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4 rounded-xl border border-[#D9D7DC] bg-[#F7F6F4] p-6">
      <div>
        <label htmlFor="unsub-email" className="mb-1 block text-[12.5px] font-semibold text-[#17171A]">
          Email address *
        </label>
        <input
          id="unsub-email"
          name="email"
          type="email"
          required
          maxLength={254}
          value={email}
          onChange={e => setEmail(e.target.value)}
          placeholder="you@institution.edu"
          className="w-full rounded-xl border border-[#D9D7DC] bg-white px-3 py-2 text-[13.5px] text-[#17171A]"
        />
      </div>
      <div>
        <label htmlFor="unsub-reason" className="mb-1 block text-[12.5px] font-semibold text-[#17171A]">
          Reason (optional)
        </label>
        <input
          id="unsub-reason"
          name="reason"
          maxLength={500}
          placeholder="Optional feedback"
          className="w-full rounded-xl border border-[#D9D7DC] bg-white px-3 py-2 text-[13.5px] text-[#17171A]"
        />
      </div>
      {error && (
        <p role="alert" className="rounded-lg border border-[#E8CDCD] bg-[#F9EFEF] px-3 py-2 text-[12.5px] text-[#7D2C2C]">
          {error}
        </p>
      )}
      <button
        type="submit"
        disabled={busy}
        className="inline-flex items-center gap-2 rounded-lg bg-[#17171A] px-5 py-2.5 text-[13px] font-medium text-white transition hover:bg-[#29292D] disabled:opacity-60"
      >
        <MailX size={15} /> {busy ? 'Updating…' : 'Unsubscribe from marketing emails'}
      </button>
    </form>
  )
}
