'use client'
import Link from 'next/link'
import { useState } from 'react'
import {
  createProjectSplitInvoice,
  deleteInvoice,
  sendCustomClientEmail,
} from '../lib/actions/finance'
import { buildWhatsAppLink, formatDate, formatINR } from '../lib/format'

export type ProjectInvoiceRow = {
  id: string
  invoice_number: string
  status: string
  due_date: string
  total: number
  amount_paid: number
  upi_link: string
}

type SplitRow = {
  name: string
  pct: number
  amount: number
  dueDate: string
}

type EmailDraft = {
  invoiceId: string
  invoiceNumber: string
  to: string
  subject: string
  body: string
}

const SPLIT_PRESETS: { label: string; parts: { name: string; pct: number }[] }[] = [
  {
    label: '50 / 50',
    parts: [
      { name: 'Advance Payment', pct: 50 },
      { name: 'Final Delivery', pct: 50 },
    ],
  },
  {
    label: '40 / 30 / 30',
    parts: [
      { name: 'Advance Payment', pct: 40 },
      { name: 'Mid Milestone', pct: 30 },
      { name: 'Final Launch', pct: 30 },
    ],
  },
  {
    label: '30 / 40 / 30',
    parts: [
      { name: 'Kickoff', pct: 30 },
      { name: 'Development', pct: 40 },
      { name: 'Handover', pct: 30 },
    ],
  },
]

function defaultDue(daysFromNow: number) {
  return new Date(Date.now() + daysFromNow * 86_400_000).toISOString().slice(0, 10)
}

export default function ProjectFinancials({
  projectId,
  clientId,
  projectTitle,
  projectValue,
  clientName,
  clientEmail = '',
  clientPhone,
  agencyUpiId,
  invoices,
}: {
  projectId: string
  clientId?: string
  projectTitle: string
  projectValue: number
  clientName: string
  clientEmail?: string
  clientPhone: string
  agencyUpiId: string
  invoices: ProjectInvoiceRow[]
}) {
  const [gstPercent, setGstPercent] = useState(18)
  const [discountAmount, setDiscountAmount] = useState(0)
  const [splits, setSplits] = useState<SplitRow[]>(() =>
    SPLIT_PRESETS[0].parts.map((p, idx) => ({
      name: p.name,
      pct: p.pct,
      amount: Math.round((projectValue * p.pct) / 100),
      dueDate: defaultDue((idx + 1) * 7),
    }))
  )
  const [draft, setDraft] = useState<EmailDraft | null>(null)
  const [busyKey, setBusyKey] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const totalInvoiced = invoices.reduce((s, i) => s + i.total, 0)
  const totalPaid = invoices.reduce((s, i) => s + i.amount_paid, 0)
  const balanceOnValue = Math.max(0, projectValue - totalPaid)
  const paidPct = projectValue > 0 ? Math.min(100, Math.round((totalPaid / projectValue) * 100)) : 0
  const totalSplitPct = splits.reduce((s, r) => s + Number(r.pct || 0), 0)

  function applyPreset(parts: { name: string; pct: number }[]) {
    setSplits(
      parts.map((p, idx) => ({
        name: p.name,
        pct: p.pct,
        amount: Math.round((projectValue * p.pct) / 100),
        dueDate: defaultDue((idx + 1) * 7),
      }))
    )
  }

  function updateSplit(idx: number, patch: Partial<SplitRow>) {
    setSplits(prev =>
      prev.map((row, i) => {
        if (i !== idx) return row
        const next = { ...row, ...patch }
        if (patch.pct !== undefined && projectValue > 0) {
          next.amount = Math.round((projectValue * (Number(patch.pct) || 0)) / 100)
        } else if (patch.amount !== undefined && projectValue > 0) {
          next.pct = Math.round(((Number(patch.amount) || 0) / projectValue) * 1000) / 10
        }
        return next
      })
    )
  }

  function openInvoiceEmailDraft(inv: ProjectInvoiceRow) {
    const balance = Math.max(0, inv.total - inv.amount_paid)
    setDraft({
      invoiceId: inv.id,
      invoiceNumber: inv.invoice_number,
      to: clientEmail,
      subject: `Invoice ${inv.invoice_number} — ${projectTitle} | XyvorA`,
      body: [
        `Hi ${clientName},`,
        ``,
        `Please find invoice ${inv.invoice_number} for "${projectTitle}".`,
        ``,
        `Invoice Total: ${formatINR(inv.total)}`,
        inv.amount_paid > 0 ? `Amount Paid: ${formatINR(inv.amount_paid)}` : '',
        `Balance Due: ${formatINR(balance)}`,
        `Due Date: ${formatDate(inv.due_date)}`,
        agencyUpiId ? `UPI ID: ${agencyUpiId}` : '',
        ``,
        `You can download the PDF invoice and submit payment confirmation (UTR) inside your XyvorA Client Portal.`,
        ``,
        `Best regards,`,
        `Team XyvorA`,
      ]
        .filter(Boolean)
        .join('\n'),
    })
  }

  async function createSplitOnly(row: SplitRow) {
    setBusyKey(row.name)
    setNotice(null)
    setError(null)
    const res = await createProjectSplitInvoice({
      projectId,
      label: row.name,
      amount: row.amount,
      gstPercent,
      discountAmount,
      dueDate: row.dueDate,
      sendEmailNow: false,
    })
    setBusyKey(null)
    if (!res.ok) setError(res.error || 'Could not generate invoice.')
    else {
      setNotice(`Generated invoice ${res.invoiceNumber} (${row.name}). Click "Send Email" below when you're ready to send it.`)
      setTimeout(() => window.location.reload(), 900)
    }
  }

  async function handleSendDraft(e: React.FormEvent) {
    e.preventDefault()
    if (!draft) return
    setBusyKey('modal')
    setNotice(null)
    setError(null)

    const res = await sendCustomClientEmail({
      to: draft.to,
      subject: draft.subject,
      body: draft.body,
      invoiceId: draft.invoiceId,
      projectId,
      clientId,
    })
    setBusyKey(null)
    if (!res.ok) setError(res.error || 'Could not send email.')
    else {
      setDraft(null)
      setNotice(`Email sent to ${draft.to} for ${draft.invoiceNumber}!`)
    }
  }

  return (
    <div className="card">
      <div className="row wrap-row">
        <div>
          <h2>Project Value &amp; Editable Payment Split</h2>
          <p className="muted">
            Customize payment stages, GST %, discount, and edit email wording before sending to the client.
          </p>
        </div>
        <Link href="/admin/invoices" className="ghost sm">
          Open Invoices Page
        </Link>
      </div>

      <div className="kpi-grid">
        <div className="kpi">
          <span className="muted">Project Value</span>
          <strong>{formatINR(projectValue)}</strong>
          <small className="muted">Edit budget in settings below</small>
        </div>
        <div className="kpi">
          <span className="muted">Invoiced (incl. GST)</span>
          <strong>{formatINR(totalInvoiced)}</strong>
          <small className="muted">{invoices.length} invoice(s)</small>
        </div>
        <div className="kpi">
          <span className="muted">Paid Collected</span>
          <strong className="ok-text">{formatINR(totalPaid)}</strong>
          <small className="muted">{paidPct}% of project value</small>
        </div>
        <div className="kpi">
          <span className="muted">Balance Remaining</span>
          <strong className={balanceOnValue > 0 ? 'err' : 'ok-text'}>
            {formatINR(balanceOnValue)}
          </strong>
          <small className="muted">Pending payment</small>
        </div>
      </div>

      <div className="note-box stack-form">
        <div className="row wrap-row">
          <div className="row compact wrap-row">
            <strong>Payment Split Plan</strong>
            <span className={Math.round(totalSplitPct) === 100 ? 'pill ok' : 'pill warn'}>
              Total: {totalSplitPct}%
            </span>
          </div>
          <div className="chips">
            {SPLIT_PRESETS.map(p => (
              <button
                key={p.label}
                type="button"
                className="chip"
                onClick={() => applyPreset(p.parts)}
              >
                {p.label}
              </button>
            ))}
            <button
              type="button"
              className="ghost xs"
              onClick={() =>
                setSplits(prev => [
                  ...prev,
                  { name: `Stage ${prev.length + 1}`, pct: 0, amount: 0, dueDate: defaultDue(14) },
                ])
              }
            >
              + Add split
            </button>
          </div>
        </div>

        <div className="grid two tight">
          <label>
            GST % (editable)
            <input
              type="number"
              min="0"
              max="28"
              step="0.5"
              value={gstPercent}
              onChange={e => setGstPercent(Math.max(0, Math.min(28, Number(e.target.value) || 0)))}
            />
          </label>
          <label>
            Discount per invoice (₹)
            <input
              type="number"
              min="0"
              step="100"
              value={discountAmount}
              onChange={e => setDiscountAmount(Math.max(0, Number(e.target.value) || 0))}
            />
          </label>
        </div>

        <div className="stack-list">
          {splits.map((row, idx) => {
            const taxable = Math.max(0, row.amount - discountAmount)
            const withGst = taxable + Math.round(taxable * (gstPercent / 100) * 100) / 100
            return (
              <div key={idx} className="milestone-box">
                <div className="grid two tight">
                  <label>
                    Stage / Split label
                    <input
                      value={row.name}
                      onChange={e => updateSplit(idx, { name: e.target.value })}
                    />
                  </label>
                  <label>
                    Due date
                    <input
                      type="date"
                      value={row.dueDate}
                      onChange={e => updateSplit(idx, { dueDate: e.target.value })}
                    />
                  </label>
                  <label>
                    Percent %
                    <input
                      type="number"
                      min="0"
                      max="100"
                      step="1"
                      value={row.pct}
                      onChange={e => updateSplit(idx, { pct: Number(e.target.value) || 0 })}
                    />
                  </label>
                  <label>
                    Base Amount (₹)
                    <input
                      type="number"
                      min="0"
                      step="100"
                      value={row.amount}
                      onChange={e => updateSplit(idx, { amount: Number(e.target.value) || 0 })}
                    />
                  </label>
                </div>
                <div className="row wrap-row">
                  <small className="muted">
                    Total with {gstPercent}% GST{discountAmount > 0 ? ` & ₹${discountAmount} disc.` : ''}:{' '}
                    <strong>{formatINR(withGst)}</strong>
                  </small>
                  <div className="row compact wrap-row">
                    <button
                      type="button"
                      className="btn xs"
                      disabled={row.amount <= 0 || busyKey === row.name}
                      onClick={() => createSplitOnly(row)}
                    >
                      {busyKey === row.name ? 'Generating...' : 'Generate Invoice'}
                    </button>
                    {splits.length > 1 && (
                      <button
                        type="button"
                        className="ghost xs danger-text"
                        onClick={() => setSplits(prev => prev.filter((_, i) => i !== idx))}
                      >
                        ✕
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      </div>

      {notice && <p className="ok-text">{notice}</p>}
      {error && <p className="err">{error}</p>}

      {invoices.length > 0 && (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Invoice #</th>
                <th>Due Date</th>
                <th>Total</th>
                <th>Paid</th>
                <th>Status</th>
                <th>Send / Remind</th>
              </tr>
            </thead>
            <tbody>
              {invoices.map(inv => {
                const balance = Math.max(0, inv.total - inv.amount_paid)
                const wa = buildWhatsAppLink(
                  clientPhone,
                  `Hi ${clientName}, friendly reminder from XyvorA for invoice ${inv.invoice_number} (${projectTitle}). Balance due: ${formatINR(balance)} (due ${formatDate(inv.due_date)}).${agencyUpiId ? ` UPI ID: ${agencyUpiId}` : ''}`
                )
                return (
                  <tr key={inv.id}>
                    <td><strong>{inv.invoice_number}</strong></td>
                    <td>{formatDate(inv.due_date)}</td>
                    <td>{formatINR(inv.total)}</td>
                    <td>{formatINR(inv.amount_paid)}</td>
                    <td>
                      <span className={inv.status === 'Paid' ? 'pill ok' : inv.status === 'Overdue' ? 'pill danger-pill' : 'pill warn'}>
                        {inv.status}
                      </span>
                    </td>
                    <td>
                      <div className="row compact wrap-row">
                        <Link href={`/invoice/${inv.id}`} className="ghost xs">View Bill</Link>
                        <a href={`/api/invoices/${inv.id}/pdf`} className="ghost xs">PDF</a>
                        {inv.status !== 'Paid' && (
                          <button
                            type="button"
                            className="btn xs"
                            onClick={() => openInvoiceEmailDraft(inv)}
                          >
                            Send Email
                          </button>
                        )}
                        {wa && inv.status !== 'Paid' && (
                          <a href={wa} target="_blank" rel="noreferrer" className="ghost xs">
                            WhatsApp
                          </a>
                        )}
                        <button
                          type="button"
                          className="ghost xs danger-text"
                          disabled={busyKey === `del-${inv.id}`}
                          onClick={async () => {
                            if (!confirm(`Delete invoice ${inv.invoice_number}? This also removes linked payments.`)) return
                            setBusyKey(`del-${inv.id}`)
                            const r = await deleteInvoice(inv.id)
                            setBusyKey(null)
                            if (r.ok) window.location.reload()
                            else setError(r.error || 'Could not delete invoice.')
                          }}
                        >
                          {busyKey === `del-${inv.id}` ? '...' : 'Delete'}
                        </button>
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      {draft && (
        <div className="modal" onClick={() => setDraft(null)}>
          <form
            onSubmit={handleSendDraft}
            className="card modal-card"
            onClick={e => e.stopPropagation()}
          >
            <div className="row">
              <h2>Edit &amp; Send Email — {draft.invoiceNumber}</h2>
              <button type="button" className="x" onClick={() => setDraft(null)}>✕</button>
            </div>
            <label>
              To (Client Email) *
              <input
                type="email"
                value={draft.to}
                onChange={e => setDraft({ ...draft, to: e.target.value })}
                required
              />
            </label>
            <label>
              Subject *
              <input
                value={draft.subject}
                onChange={e => setDraft({ ...draft, subject: e.target.value })}
                required
              />
            </label>
            <label>
              Message Body (editable) *
              <textarea
                rows={10}
                value={draft.body}
                onChange={e => setDraft({ ...draft, body: e.target.value })}
                required
              />
            </label>
            <div className="row">
              <button type="submit" className="btn" disabled={busyKey === 'modal'}>
                {busyKey === 'modal' ? 'Sending...' : 'Send Email Now'}
              </button>
              <button type="button" className="ghost" onClick={() => setDraft(null)}>
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}
