'use client'
import { useActionState, useState } from 'react'
import {
  createRecurringInvoice,
  deleteRecurringInvoice,
  reviewPaymentProof,
  toggleRecurringInvoice,
} from '../lib/actions/tiers'
import type { ActionState } from '../app/actions'
import { formatDate, formatDateTime, formatINR } from '../lib/format'

export default function InvoiceExtras({
  clients,
  proofs,
  recurring,
}: {
  clients: { id: string; name: string }[]
  proofs: {
    id: string
    invoice_number: string
    clientName: string
    amount: number
    utr_reference: string
    status: string
    notes: string
    created_at: string
  }[]
  recurring: {
    id: string
    clientName: string
    title: string
    frequency: string
    amount: number
    gst_percent: number
    next_run_date: string
    active: boolean
  }[]
}) {
  const [showRec, setShowRec] = useState(false)
  const [state, act, pending] = useActionState<ActionState, FormData>(
    async (prev, fd) => {
      const res = await createRecurringInvoice(prev, fd)
      if (res?.ok) setShowRec(false)
      return res
    },
    null
  )

  return (
    <div className="stack">
      <div className="card table-card">
        <h2>Pending Payment Proofs (&ldquo;I&apos;ve Paid&rdquo; UTR submissions)</h2>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Invoice</th>
                <th>Client</th>
                <th>Amount</th>
                <th>UTR / Ref</th>
                <th>Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {proofs.map(p => (
                <tr key={p.id}>
                  <td><strong>{p.invoice_number}</strong></td>
                  <td>
                    {p.clientName}
                    <div className="muted">{formatDateTime(p.created_at)}</div>
                  </td>
                  <td><strong>{formatINR(p.amount)}</strong></td>
                  <td>{p.utr_reference}</td>
                  <td><span className={p.status === 'Approved' ? 'pill ok' : p.status === 'Rejected' ? 'pill danger-pill' : 'pill warn'}>{p.status}</span></td>
                  <td>
                    {p.status === 'Pending' && (
                      <div className="row compact">
                        <button
                          type="button"
                          className="btn xs"
                          onClick={async () => {
                            await reviewPaymentProof(p.id, 'Approved')
                            window.location.reload()
                          }}
                        >
                          Approve
                        </button>
                        <button
                          type="button"
                          className="ghost xs danger-text"
                          onClick={async () => {
                            await reviewPaymentProof(p.id, 'Rejected')
                            window.location.reload()
                          }}
                        >
                          Reject
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
              {proofs.length === 0 && (
                <tr><td colSpan={6} className="muted">No payment proofs submitted yet.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="card">
        <div className="row">
          <div>
            <h2>Recurring Retainer Invoices</h2>
            <p className="muted">Auto-generated on their due date by your daily Vercel Cron job.</p>
          </div>
          <button type="button" className="btn sm" onClick={() => setShowRec(v => !v)}>
            {showRec ? 'Close form' : '+ Add retainer'}
          </button>
        </div>

        {showRec && (
          <form action={act} className="stack-form">
            <div className="grid two tight">
              <label>
                Client *
                <select name="client_id" required defaultValue="">
                  <option value="" disabled>Select client...</option>
                  {clients.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </label>
              <label>
                Retainer title *
                <input name="title" placeholder="Monthly SEO & Maintenance" required />
              </label>
              <label>
                Frequency
                <select name="frequency" defaultValue="monthly">
                  <option value="monthly">Monthly</option>
                  <option value="quarterly">Quarterly</option>
                  <option value="yearly">Yearly</option>
                </select>
              </label>
              <label>
                Amount (₹) *
                <input name="amount" type="number" min="1" required />
              </label>
              <label>
                GST %
                <input name="gst_percent" type="number" min="0" max="28" defaultValue="18" />
              </label>
              <label>
                Next invoice date
                <input name="next_run_date" type="date" defaultValue={new Date().toISOString().slice(0, 10)} />
              </label>
            </div>
            {state?.error && <p className="err">{state.error}</p>}
            <button className="btn sm" disabled={pending}>
              {pending ? 'Saving...' : 'Save retainer'}
            </button>
          </form>
        )}

        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Title</th>
                <th>Client</th>
                <th>Cycle</th>
                <th>Amount</th>
                <th>Next Run</th>
                <th>Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {recurring.map(r => (
                <tr key={r.id}>
                  <td><strong>{r.title}</strong></td>
                  <td>{r.clientName}</td>
                  <td>{r.frequency}</td>
                  <td>{formatINR(r.amount)} (+{r.gst_percent}% GST)</td>
                  <td>{formatDate(r.next_run_date)}</td>
                  <td><span className={r.active ? 'pill ok' : 'pill hold'}>{r.active ? 'Active' : 'Paused'}</span></td>
                  <td>
                    <div className="row compact">
                      <button
                        type="button"
                        className="ghost xs"
                        onClick={async () => {
                          await toggleRecurringInvoice(r.id, !r.active)
                          window.location.reload()
                        }}
                      >
                        {r.active ? 'Pause' : 'Resume'}
                      </button>
                      <button
                        type="button"
                        className="ghost xs danger-text"
                        onClick={async () => {
                          await deleteRecurringInvoice(r.id)
                          window.location.reload()
                        }}
                      >
                        Delete
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {recurring.length === 0 && (
                <tr><td colSpan={7} className="muted">No recurring retainers configured yet.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
