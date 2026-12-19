'use client'
import { useActionState, useState } from 'react'
import { clientSignContract, createSupportTicket, replyToTicket } from '../lib/actions/tiers'
import type { ActionState } from '../app/actions'
import { formatDate, formatDateTime, formatINR } from '../lib/format'

export function ClientOnboardingChecklist({
  profileComplete,
  hasFiles,
  hasSignedContract,
  hasApprovedMilestone,
  onNavigate,
}: {
  profileComplete: boolean
  hasFiles: boolean
  hasSignedContract: boolean
  hasApprovedMilestone: boolean
  onNavigate: (tab: 'profile' | 'files' | 'contracts' | 'projects') => void
}) {
  const steps = [
    { done: profileComplete, label: 'Complete your profile & contact info', tab: 'profile' as const },
    { done: hasFiles, label: 'Upload brand assets / logo files', tab: 'files' as const },
    { done: hasSignedContract, label: 'Review & e-sign project agreement', tab: 'contracts' as const },
    { done: hasApprovedMilestone, label: 'Approve your kickoff milestone', tab: 'projects' as const },
  ]
  const doneCount = steps.filter(s => s.done).length
  if (doneCount === steps.length) return null

  return (
    <div className="card">
      <div className="row">
        <h3>Getting started checklist</h3>
        <span className="tag">{doneCount}/{steps.length} done</span>
      </div>
      <div className="bar">
        <i style={{ width: `${Math.round((doneCount / steps.length) * 100)}%` }} />
      </div>
      <div className="stack-list">
        {steps.map(st => (
          <button
            key={st.label}
            type="button"
            className="reminder-row"
            onClick={() => onNavigate(st.tab)}
            style={{ background: st.done ? '#f0fdf4' : '#f8fafc', width: '100%', textAlign: 'left' }}
          >
            <span>{st.done ? '✅' : '⬜'}</span>
            <span className={st.done ? 'strike' : ''}>{st.label}</span>
          </button>
        ))}
      </div>
    </div>
  )
}

export function ClientContractsTab({
  contracts,
}: {
  contracts: {
    id: string
    contract_number: string
    title: string
    body: string
    status: string
    start_date: string
    end_date: string
    signed_name: string
    signed_at: string
  }[]
}) {
  const [state, act, pending] = useActionState<ActionState, FormData>(clientSignContract, null)

  return (
    <div className="stack">
      {state?.ok && <p className="ok-text">{state.message}</p>}
      {state?.error && <p className="err">{state.error}</p>}
      {contracts.length === 0 ? (
        <div className="card"><p className="muted">No agreements shared yet.</p></div>
      ) : (
        contracts.map(c => (
          <div key={c.id} className="card">
            <div className="row">
              <div>
                <h2>{c.title}</h2>
                <small className="muted">
                  {c.contract_number}
                  {c.start_date ? ` • ${formatDate(c.start_date)}` : ''}
                  {c.end_date ? ` → ${formatDate(c.end_date)}` : ''}
                </small>
              </div>
              <span className={c.status === 'Signed' ? 'pill ok' : 'pill warn'}>{c.status}</span>
            </div>
            <div className="note-box" style={{ whiteSpace: 'pre-wrap' }}>
              {c.body}
            </div>
            {c.status === 'Signed' ? (
              <p className="ok-text">
                Signed by <strong>{c.signed_name}</strong> on {formatDateTime(c.signed_at)}
              </p>
            ) : (
              <form action={act} className="row compact wrap-row">
                <input type="hidden" name="contract_id" value={c.id} />
                <input
                  name="signed_name"
                  placeholder="Type your full legal name to e-sign..."
                  required
                  style={{ flex: 1, minWidth: 220 }}
                />
                <button className="btn sm" disabled={pending}>
                  {pending ? 'Signing...' : 'Accept & Sign'}
                </button>
              </form>
            )}
          </div>
        ))
      )}
    </div>
  )
}

export function ClientFileUploadBox({
  projects,
}: {
  projects: { id: string; title: string }[]
}) {
  const [uploading, setUploading] = useState(false)
  const [msg, setMsg] = useState<{ ok?: boolean; text: string } | null>(null)

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = e.currentTarget
    const fd = new FormData(form)
    setUploading(true)
    setMsg(null)
    try {
      const res = await fetch('/api/files/client-upload', { method: 'POST', body: fd })
      const data = (await res.json()) as { error?: string }
      if (!res.ok) setMsg({ ok: false, text: data.error || 'Upload failed.' })
      else {
        setMsg({ ok: true, text: 'File uploaded! Refreshing...' })
        form.reset()
        window.location.reload()
      }
    } catch {
      setMsg({ ok: false, text: 'Upload failed.' })
    } finally {
      setUploading(false)
    }
  }

  return (
    <form onSubmit={onSubmit} className="note-box stack-form">
      <strong>Upload brand assets, logos, or documents</strong>
      <div className="row compact wrap-row">
        <input type="file" name="file" required />
        <select name="project_id" defaultValue="">
          <option value="">General account asset</option>
          {projects.map(p => <option key={p.id} value={p.id}>{p.title}</option>)}
        </select>
        <button className="btn sm" disabled={uploading}>
          {uploading ? 'Uploading...' : 'Upload file'}
        </button>
      </div>
      {msg && <small className={msg.ok ? 'ok-text' : 'err'}>{msg.text}</small>}
    </form>
  )
}

export function PaymentProofModal({
  invoice,
  onClose,
}: {
  invoice: { id: string; invoice_number: string; balance: number }
  onClose: () => void
}) {
  const [submitting, setSubmitting] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [ok, setOk] = useState(false)

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const fd = new FormData(e.currentTarget)
    setSubmitting(true)
    setErr(null)
    try {
      const res = await fetch('/api/payments/proof', { method: 'POST', body: fd })
      const data = (await res.json()) as { error?: string }
      if (!res.ok) setErr(data.error || 'Submission failed.')
      else {
        setOk(true)
        setTimeout(() => {
          onClose()
          window.location.reload()
        }, 1200)
      }
    } catch {
      setErr('Submission failed.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="modal" onClick={onClose}>
      <form onSubmit={onSubmit} className="card modal-card" onClick={e => e.stopPropagation()}>
        <div className="row">
          <h2>Submit Payment Proof — {invoice.invoice_number}</h2>
          <button type="button" className="x" onClick={onClose}>✕</button>
        </div>
        <p className="muted">Balance due: <strong>{formatINR(invoice.balance)}</strong></p>
        <input type="hidden" name="invoice_id" value={invoice.id} />
        <label>
          Amount paid (₹) *
          <input name="amount" type="number" step="0.01" defaultValue={invoice.balance} required />
        </label>
        <label>
          UTR / Transaction Reference *
          <input name="utr_reference" placeholder="e.g. 431234567890" required />
        </label>
        <label>
          Payment screenshot (optional)
          <input name="screenshot" type="file" accept="image/*" />
        </label>
        <label>
          Notes
          <input name="notes" placeholder="Paid via GPay / PhonePe / NEFT" />
        </label>
        {err && <p className="err">{err}</p>}
        {ok && <p className="ok-text">Proof submitted! XyvorA will verify and mark it paid.</p>}
        <button className="btn" disabled={submitting || ok}>
          {submitting ? 'Submitting...' : 'Submit proof'}
        </button>
      </form>
    </div>
  )
}

export function ClientTicketsSection({
  tickets,
  projects,
}: {
  tickets: {
    id: string
    ticket_number: string
    subject: string
    message: string
    status: string
    priority: string
    created_at: string
    replies: { id: string; author_name: string; author_role: string; body: string; created_at: string }[]
  }[]
  projects: { id: string; title: string }[]
}) {
  const [createState, createAct, createPending] = useActionState<ActionState, FormData>(createSupportTicket, null)
  const [replyState, replyAct, replyPending] = useActionState<ActionState, FormData>(replyToTicket, null)

  return (
    <div className="stack">
      <form action={createAct} className="card">
        <h2>New support ticket</h2>
        <div className="grid two tight">
          <label>
            Related project (optional)
            <select name="project_id" defaultValue="">
              <option value="">General inquiry</option>
              {projects.map(p => <option key={p.id} value={p.id}>{p.title}</option>)}
            </select>
          </label>
          <label>
            Priority
            <select name="priority" defaultValue="Medium">
              <option value="Low">Low</option>
              <option value="Medium">Medium</option>
              <option value="High">High</option>
              <option value="Urgent">Urgent</option>
            </select>
          </label>
        </div>
        <label>
          Subject *
          <input name="subject" placeholder="Need domain DNS update / change request" required />
        </label>
        <label>
          Message *
          <textarea name="message" rows={3} placeholder="Describe what you need..." required />
        </label>
        {createState?.error && <p className="err">{createState.error}</p>}
        {createState?.ok && <p className="ok-text">{createState.message}</p>}
        <button className="btn sm" disabled={createPending}>
          {createPending ? 'Submitting...' : 'Create ticket'}
        </button>
      </form>

      {tickets.map(t => (
        <div key={t.id} className="card">
          <div className="row">
            <div>
              <h3>{t.ticket_number}: {t.subject}</h3>
              <small className="muted">{formatDateTime(t.created_at)}</small>
            </div>
            <div className="row compact">
              <span className="tag">{t.priority}</span>
              <span className="pill">{t.status}</span>
            </div>
          </div>
          <p>{t.message}</p>
          {t.replies.length > 0 && (
            <div className="stack-list">
              {t.replies.map(r => (
                <div key={r.id} className="timeline-item">
                  <div className="row">
                    <strong>{r.author_name}</strong>
                    <small className="muted">{formatDateTime(r.created_at)}</small>
                  </div>
                  <p>{r.body}</p>
                </div>
              ))}
            </div>
          )}
          <form action={replyAct} className="row compact">
            <input type="hidden" name="ticket_id" value={t.id} />
            <input name="body" placeholder="Reply to this ticket..." required />
            <button className="ghost sm" disabled={replyPending}>Reply</button>
          </form>
          {replyState?.ok && <small className="ok-text">{replyState.message}</small>}
        </div>
      ))}
    </div>
  )
}
