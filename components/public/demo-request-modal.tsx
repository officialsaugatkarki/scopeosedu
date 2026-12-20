'use client'

import { useEffect, useState } from 'react'
import { CheckCircle2, Send, X } from 'lucide-react'
import { submitDemoOrContactRequest } from '@/app/public-actions'
import { useToast } from '@/components/ui/toast-system'

export function DemoRequestModal({
  initialType = 'demo',
  onClose,
}: {
  initialType?: 'demo' | 'contact' | 'sales'
  onClose: () => void
}) {
  const { showToast } = useToast()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [submitted, setSubmitted] = useState(false)
  const [requestType, setRequestType] = useState<'demo' | 'contact' | 'sales'>(initialType)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setBusy(true)
    setError('')
    const form = new FormData(e.currentTarget)
    form.set('request_type', requestType)
    try {
      const res = await submitDemoOrContactRequest(form)
      if (!res.ok) {
        setError(res.message)
        showToast(res.message, 'error')
      } else {
        setSubmitted(true)
        showToast('Inquiry submitted to ScopeOS.', 'success')
      }
    } catch {
      const msg = 'Network error while submitting your request. Please try again.'
      setError(msg)
      showToast(msg, 'error')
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
        role="dialog"
        aria-modal="true"
        aria-labelledby="demo-modal-title"
        className="admission-dialog relative max-h-[92vh] w-full max-w-[540px] overflow-y-auto bg-white p-8"
        onClick={e => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close request dialog"
          className="absolute right-4 top-4 inline-flex h-8 w-8 items-center justify-center rounded-md text-[#77757D] hover:bg-[#F3F1EC] hover:text-[#17171A] transition-colors"
        >
          <X size={16} />
        </button>

        <p className="font-mono text-[10px] font-medium tracking-[0.12em] text-[#77757D] uppercase">
          Institutional Inquiry
        </p>
        <h2
          id="demo-modal-title"
          className="mt-1.5 font-serif text-[32px] font-normal leading-tight tracking-[-0.02em] text-[#17171A]"
        >
          {requestType === 'demo'
            ? 'Request a guided demo'
            : requestType === 'sales'
              ? 'Request custom pricing'
              : 'Contact ScopeOS'}
        </h2>
        <p className="mt-2 text-[13.5px] leading-relaxed text-[#77757D]">
          Tell us about your institution. ScopeOS provisions every workspace directly after verification.
        </p>

        {submitted ? (
          <div className="mt-6 rounded-xl border border-[#D2E5DC] bg-[#F1F7F4] p-5 text-[#1E6347]">
            <div className="flex items-start gap-3">
              <CheckCircle2 size={18} className="mt-0.5 shrink-0" />
              <div>
                <p className="text-[14px] font-semibold">Request received</p>
                <p className="mt-1 text-[13px] leading-relaxed">
                  Thank you for reaching out to ScopeOS. Our team will review your institutional details and respond to the email address you provided.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="mt-4 rounded-full bg-[#17171A] px-4 py-2 text-[13px] font-medium text-white hover:bg-[#29292D]"
            >
              Done
            </button>
          </div>
        ) : (
          <form onSubmit={onSubmit} className="mt-6 space-y-4">
            <input
              type="text"
              name="website_url"
              tabIndex={-1}
              autoComplete="off"
              className="hidden"
              aria-hidden="true"
            />

            <div className="flex gap-1 rounded-lg bg-[#F3F1EC] border border-[#D9D7DC] p-1">
              {[
                { id: 'demo', label: 'Request Demo' },
                { id: 'sales', label: 'Pricing Quote' },
                { id: 'contact', label: 'General Contact' },
              ].map(opt => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setRequestType(opt.id as 'demo' | 'contact' | 'sales')}
                  className={`flex-1 rounded-md px-2.5 py-1.5 text-[12px] font-medium transition-all ${
                    requestType === opt.id
                      ? 'bg-white text-[#17171A] shadow-xs'
                      : 'text-[#77757D] hover:text-[#17171A]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <div className="grid gap-3.5 sm:grid-cols-2">
              <div>
                <label htmlFor="req-name" className="mb-1.5 block text-[12px] font-medium text-[#373737]">
                  Full name *
                </label>
                <input
                  id="req-name"
                  name="full_name"
                  required
                  maxLength={120}
                  placeholder="Your name"
                  className="w-full rounded-lg border border-[#D9D7DC] px-3 py-2 text-[13.5px] text-[#17171A] focus:border-[#29292D] focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="req-email" className="mb-1.5 block text-[12px] font-medium text-[#373737]">
                  Work email *
                </label>
                <input
                  id="req-email"
                  name="email"
                  type="email"
                  required
                  maxLength={254}
                  placeholder="you@institution.edu"
                  className="w-full rounded-lg border border-[#D9D7DC] px-3 py-2 text-[13.5px] text-[#17171A] focus:border-[#29292D] focus:outline-none"
                />
              </div>
            </div>

            <div className="grid gap-3.5 sm:grid-cols-2">
              <div>
                <label htmlFor="req-inst" className="mb-1.5 block text-[12px] font-medium text-[#373737]">
                  Institution name
                </label>
                <input
                  id="req-inst"
                  name="institution_name"
                  maxLength={160}
                  placeholder="School or college name"
                  className="w-full rounded-lg border border-[#D9D7DC] px-3 py-2 text-[13.5px] text-[#17171A] focus:border-[#29292D] focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="req-type" className="mb-1.5 block text-[12px] font-medium text-[#373737]">
                  Institution type
                </label>
                <select
                  id="req-type"
                  name="institution_type"
                  defaultValue=""
                  className="w-full rounded-lg border border-[#D9D7DC] bg-white px-3 py-2 text-[13.5px] text-[#17171A] focus:border-[#29292D] focus:outline-none"
                >
                  <option value="">Select type…</option>
                  <option value="school">School (K–12)</option>
                  <option value="college">College</option>
                  <option value="university">University</option>
                  <option value="training_institute">Training Institute</option>
                  <option value="academy">Academy</option>
                  <option value="other">Other</option>
                </select>
              </div>
            </div>

            <div className="grid gap-3.5 sm:grid-cols-3">
              <div>
                <label htmlFor="req-phone" className="mb-1.5 block text-[12px] font-medium text-[#373737]">
                  Phone (optional)
                </label>
                <input
                  id="req-phone"
                  name="phone"
                  maxLength={40}
                  placeholder="+977 ..."
                  className="w-full rounded-lg border border-[#D9D7DC] px-3 py-2 text-[13.5px] text-[#17171A] focus:border-[#29292D] focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="req-country" className="mb-1.5 block text-[12px] font-medium text-[#373737]">
                  Country
                </label>
                <input
                  id="req-country"
                  name="country"
                  maxLength={80}
                  placeholder="e.g. Nepal"
                  className="w-full rounded-lg border border-[#D9D7DC] px-3 py-2 text-[13.5px] text-[#17171A] focus:border-[#29292D] focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="req-students" className="mb-1.5 block text-[12px] font-medium text-[#373737]">
                  Est. students
                </label>
                <input
                  id="req-students"
                  name="estimated_students"
                  type="number"
                  min={0}
                  max={10000000}
                  placeholder="e.g. 500"
                  className="w-full rounded-lg border border-[#D9D7DC] px-3 py-2 text-[13.5px] text-[#17171A] focus:border-[#29292D] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label htmlFor="req-message" className="mb-1.5 block text-[12px] font-medium text-[#373737]">
                How can we help?
              </label>
              <textarea
                id="req-message"
                name="message"
                rows={3}
                maxLength={2500}
                placeholder="Share your academic structure, departments, or questions…"
                className="w-full rounded-lg border border-[#D9D7DC] px-3 py-2 text-[13.5px] text-[#17171A] focus:border-[#29292D] focus:outline-none"
              />
            </div>

            {error && (
              <p
                role="alert"
                className="rounded-lg border border-[#EBD1D1] bg-[#FBF2F2] px-3 py-2 text-[12.5px] text-[#8E2E2E]"
              >
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={busy}
              className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#17171A] px-4 py-2.5 text-[13.5px] font-medium text-white transition-colors hover:bg-[#29292D] disabled:opacity-60"
            >
              <Send size={14} /> {busy ? 'Sending…' : 'Submit inquiry'}
            </button>
          </form>
        )}
      </section>
    </div>
  )
}
