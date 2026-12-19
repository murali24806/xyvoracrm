'use client'
import { useActionState, useState } from 'react'
import {
  convertProposalToInvoice,
  createInvoice,
  createProposal,
  deleteInvoice,
  recordPayment,
  sendOverdueReminder,
  updateInvoiceStatus,
} from '../lib/actions/finance'
import type { ActionState } from '../app/actions'
import { formatDate, formatINR } from '../lib/format'

type LineItem = {
  description: string
  quantity: number
  unitPrice: number
}

export type InvoiceRecord = {
  id: string
  invoice_number: string
  client_id: string
  clientName: string
  status: string
  issue_date: string
  due_date: string
  subtotal: number
  discount_amount: number
  gst_percent: number
  gst_amount: number
  total: number
  amount_paid: number
  payment_link: string
  upi_link: string
}

export type ProposalRecord = {
  id: string
  proposal_number: string
  client_id: string | null
  clientName: string
  title: string
  total: number
  valid_until: string
  status: string
}

export type PaymentRecord = {
  id: string
  invoice_number: string
  clientName: string
  amount: number
  payment_date: string
  method: string
  reference: string
}

export default function InvoicesManager({
  invoices,
  proposals,
  payments,
  clients,
  projects,
  milestones,
  resendConfigured,
  openNewByDefault = false,
}: {
  invoices: InvoiceRecord[]
  proposals: ProposalRecord[]
  payments: PaymentRecord[]
  clients: { id: string; name: string }[]
  projects: { id: string; client_id: string; title: string }[]
  milestones: { id: string; project_id: string; title: string; amount: number }[]
  resendConfigured: boolean
  openNewByDefault?: boolean
}) {
  const [tab, setTab] = useState<'invoices' | 'proposals' | 'payments'>('invoices')
  const [showNewInv, setShowNewInv] = useState(openNewByDefault)
  const [showNewProp, setShowNewProp] = useState(false)
  const [payingInv, setPayingInv] = useState<InvoiceRecord | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  // Invoice line items builder
  const [selectedClient, setSelectedClient] = useState('')
  const [selectedProject, setSelectedProject] = useState('')
  const [selectedMilestone, setSelectedMilestone] = useState('')
  const [items, setItems] = useState<LineItem[]>([
    { description: 'Website Design & Development', quantity: 1, unitPrice: 25000 },
  ])
  const [discountAmt, setDiscountAmt] = useState(0)
  const [gstPct, setGstPct] = useState(18)

  // Proposal line items builder
  const [propItems, setPropItems] = useState<LineItem[]>([
    { description: 'Brand Identity & Website Package', quantity: 1, unitPrice: 45000 },
  ])

  const [invState, invAct, invPending] = useActionState<ActionState, FormData>(
    async (prev, fd) => {
      const res = await createInvoice(prev, fd)
      if (res?.ok) setShowNewInv(false)
      return res
    },
    null
  )
  const [propState, propAct, propPending] = useActionState<ActionState, FormData>(
    async (prev, fd) => {
      const res = await createProposal(prev, fd)
      if (res?.ok) setShowNewProp(false)
      return res
    },
    null
  )
  const [payState, payAct, payPending] = useActionState<ActionState, FormData>(
    async (prev, fd) => {
      const res = await recordPayment(prev, fd)
      if (res?.ok) setPayingInv(null)
      return res
    },
    null
  )

  const subtotal = items.reduce((s, i) => s + i.quantity * i.unitPrice, 0)
  const taxable = Math.max(0, subtotal - discountAmt)
  const gstVal = Math.round(taxable * (gstPct / 100) * 100) / 100
  const grandTotal = taxable + gstVal

  function handleMilestonePick(msId: string) {
    setSelectedMilestone(msId)
    const ms = milestones.find(m => m.id === msId)
    if (ms) {
      setItems([{ description: `Milestone: ${ms.title}`, quantity: 1, unitPrice: ms.amount || 10000 }])
    }
  }

  return (
    <div>
      <div className="page-head">
        <div>
          <h1>Proposals &amp; Invoices</h1>
          <p className="muted">
            GST invoicing in ₹ (auto-numbered XYV-0001), PDF downloads, UPI links &amp; payment tracking.
          </p>
        </div>
        <div className="row compact wrap-row">
          <button
            type="button"
            className="ghost sm"
            onClick={() => {
              setTab('proposals')
              setShowNewProp(v => !v)
            }}
          >
            + New proposal
          </button>
          <button
            type="button"
            className="btn sm"
            onClick={() => {
              setTab('invoices')
              setShowNewInv(v => !v)
            }}
          >
            + Create invoice
          </button>
        </div>
      </div>

      {!resendConfigured && (
        <div className="alert">
          <strong>Integration status:</strong> Resend (RESEND_API_KEY) not set — email buttons fall back gracefully. UPI deep links work automatically from Agency Settings.
        </div>
      )}

      {notice && <p className="ok-text">{notice}</p>}
      {invState?.ok && <p className="ok-text">{invState.message}</p>}
      {propState?.ok && <p className="ok-text">{propState.message}</p>}
      {payState?.ok && <p className="ok-text">{payState.message}</p>}

      {showNewInv && (
        <form action={invAct} className="card">
          <h2>Create GST Invoice</h2>
          <input type="hidden" name="items_json" value={JSON.stringify(items)} />
          <div className="grid two tight">
            <label>
              Client *
              <select
                name="client_id"
                value={selectedClient}
                onChange={e => {
                  setSelectedClient(e.target.value)
                  setSelectedProject('')
                }}
                required
              >
                <option value="" disabled>
                  Select client...
                </option>
                {clients.map(c => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Project (optional)
              <select
                name="project_id"
                value={selectedProject}
                onChange={e => setSelectedProject(e.target.value)}
              >
                <option value="">None</option>
                {projects
                  .filter(p => !selectedClient || p.client_id === selectedClient)
                  .map(p => (
                    <option key={p.id} value={p.id}>
                      {p.title}
                    </option>
                  ))}
              </select>
            </label>
            <label>
              Bill from Milestone (optional)
              <select
                name="milestone_id"
                value={selectedMilestone}
                onChange={e => handleMilestonePick(e.target.value)}
              >
                <option value="">Custom line items</option>
                {milestones
                  .filter(m => !selectedProject || m.project_id === selectedProject)
                  .map(m => (
                    <option key={m.id} value={m.id}>
                      {m.title} ({formatINR(m.amount)})
                    </option>
                  ))}
              </select>
            </label>
            <label>
              Status
              <select name="status" defaultValue="Sent">
                <option value="Draft">Draft</option>
                <option value="Sent">Sent</option>
              </select>
            </label>
            <label>
              Issue date
              <input
                name="issue_date"
                type="date"
                defaultValue={new Date().toISOString().slice(0, 10)}
              />
            </label>
            <label>
              Due date
              <input
                name="due_date"
                type="date"
                defaultValue={new Date(Date.now() + 14 * 86_400_000).toISOString().slice(0, 10)}
              />
            </label>
            <label>
              Discount (₹)
              <input
                name="discount_amount"
                type="number"
                min="0"
                value={discountAmt}
                onChange={e => setDiscountAmt(Number(e.target.value) || 0)}
              />
            </label>
            <label>
              GST %
              <input
                name="gst_percent"
                type="number"
                min="0"
                max="28"
                value={gstPct}
                onChange={e => setGstPct(Number(e.target.value) || 0)}
              />
            </label>
          </div>

          <div className="line-items">
            <div className="row">
              <strong>Line items</strong>
              <button
                type="button"
                className="ghost xs"
                onClick={() => setItems(p => [...p, { description: '', quantity: 1, unitPrice: 0 }])}
              >
                + Add item
              </button>
            </div>
            {items.map((item, idx) => (
              <div key={idx} className="line-row">
                <input
                  placeholder="Description"
                  value={item.description}
                  onChange={e =>
                    setItems(prev =>
                      prev.map((x, i) => (i === idx ? { ...x, description: e.target.value } : x))
                    )
                  }
                  required
                />
                <input
                  type="number"
                  min="1"
                  value={item.quantity}
                  onChange={e =>
                    setItems(prev =>
                      prev.map((x, i) => (i === idx ? { ...x, quantity: Number(e.target.value) || 1 } : x))
                    )
                  }
                />
                <input
                  type="number"
                  min="0"
                  step="100"
                  value={item.unitPrice}
                  onChange={e =>
                    setItems(prev =>
                      prev.map((x, i) => (i === idx ? { ...x, unitPrice: Number(e.target.value) || 0 } : x))
                    )
                  }
                />
                <span className="muted">{formatINR(item.quantity * item.unitPrice)}</span>
                {items.length > 1 && (
                  <button
                    type="button"
                    className="ghost xs danger-text"
                    onClick={() => setItems(prev => prev.filter((_, i) => i !== idx))}
                  >
                    ✕
                  </button>
                )}
              </div>
            ))}
            <div className="row">
              <span className="muted">
                Subtotal: {formatINR(subtotal)} • GST ({gstPct}%): {formatINR(gstVal)}
              </span>
              <strong>Total: {formatINR(grandTotal)}</strong>
            </div>
          </div>

          <label>
            Notes
            <textarea name="notes" rows={2} placeholder="Bank transfer / UPI instructions..." />
          </label>
          <div className="row compact wrap-row">
            <label className="check-label">
              <input type="checkbox" name="send_email" defaultChecked={false} />
              <span>Email invoice immediately (leave unchecked to send later)</span>
            </label>
          </div>
          {invState?.error && <p className="err">{invState.error}</p>}
          <button className="btn" disabled={invPending}>
            {invPending ? 'Creating invoice...' : 'Issue invoice'}
          </button>
        </form>
      )}

      {showNewProp && (
        <form action={propAct} className="card">
          <h2>New Proposal / Quote</h2>
          <input type="hidden" name="items_json" value={JSON.stringify(propItems)} />
          <div className="grid two tight">
            <label>
              Proposal title *
              <input name="title" placeholder="E-commerce Redesign & SEO Retainer" required />
            </label>
            <label>
              Client
              <select name="client_id" defaultValue="">
                <option value="">Select client (optional)...</option>
                {clients.map(c => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Discount %
              <input name="discount_percent" type="number" min="0" max="100" defaultValue="0" />
            </label>
            <label>
              GST %
              <input name="gst_percent" type="number" min="0" max="28" defaultValue="18" />
            </label>
            <label>
              Valid until
              <input
                name="valid_until"
                type="date"
                defaultValue={new Date(Date.now() + 15 * 86_400_000).toISOString().slice(0, 10)}
              />
            </label>
          </div>
          <div className="line-items">
            <div className="row">
              <strong>Quote items</strong>
              <button
                type="button"
                className="ghost xs"
                onClick={() =>
                  setPropItems(p => [...p, { description: '', quantity: 1, unitPrice: 0 }])
                }
              >
                + Add item
              </button>
            </div>
            {propItems.map((item, idx) => (
              <div key={idx} className="line-row">
                <input
                  placeholder="Scope item"
                  value={item.description}
                  onChange={e =>
                    setPropItems(prev =>
                      prev.map((x, i) => (i === idx ? { ...x, description: e.target.value } : x))
                    )
                  }
                  required
                />
                <input
                  type="number"
                  min="1"
                  value={item.quantity}
                  onChange={e =>
                    setPropItems(prev =>
                      prev.map((x, i) => (i === idx ? { ...x, quantity: Number(e.target.value) || 1 } : x))
                    )
                  }
                />
                <input
                  type="number"
                  min="0"
                  step="100"
                  value={item.unitPrice}
                  onChange={e =>
                    setPropItems(prev =>
                      prev.map((x, i) => (i === idx ? { ...x, unitPrice: Number(e.target.value) || 0 } : x))
                    )
                  }
                />
                <span className="muted">{formatINR(item.quantity * item.unitPrice)}</span>
              </div>
            ))}
          </div>
          <label>
            Notes
            <textarea name="notes" rows={2} placeholder="Scope & validity notes..." />
          </label>
          {propState?.error && <p className="err">{propState.error}</p>}
          <button className="btn" disabled={propPending}>
            {propPending ? 'Creating...' : 'Create proposal'}
          </button>
        </form>
      )}

      <div className="filter-bar">
        <div className="chips">
          <button
            type="button"
            className={tab === 'invoices' ? 'chip active' : 'chip'}
            onClick={() => setTab('invoices')}
          >
            Invoices ({invoices.length})
          </button>
          <button
            type="button"
            className={tab === 'proposals' ? 'chip active' : 'chip'}
            onClick={() => setTab('proposals')}
          >
            Proposals ({proposals.length})
          </button>
          <button
            type="button"
            className={tab === 'payments' ? 'chip active' : 'chip'}
            onClick={() => setTab('payments')}
          >
            Payment log ({payments.length})
          </button>
        </div>
      </div>

      {tab === 'invoices' && (
        <div className="card table-card">
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Invoice #</th>
                  <th>Client</th>
                  <th>Due Date</th>
                  <th>Total (GST)</th>
                  <th>Paid</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {invoices.map(inv => (
                  <tr key={inv.id}>
                    <td>
                      <strong>{inv.invoice_number}</strong>
                      <div className="muted">Issued {formatDate(inv.issue_date)}</div>
                    </td>
                    <td>{inv.clientName}</td>
                    <td>{formatDate(inv.due_date)}</td>
                    <td>
                      <strong>{formatINR(inv.total)}</strong>
                      <div className="muted">incl. {inv.gst_percent}% GST</div>
                    </td>
                    <td>{formatINR(inv.amount_paid)}</td>
                    <td>
                      <select
                        value={inv.status}
                        onChange={async e => {
                          await updateInvoiceStatus(inv.id, e.target.value)
                          window.location.reload()
                        }}
                      >
                        <option value="Draft">Draft</option>
                        <option value="Sent">Sent</option>
                        <option value="Partial">Partial</option>
                        <option value="Paid">Paid</option>
                        <option value="Overdue">Overdue</option>
                      </select>
                    </td>
                    <td>
                      <div className="row compact wrap-row">
                        <a href={`/invoice/${inv.id}`} className="ghost xs">
                          View Bill
                        </a>
                        <a href={`/api/invoices/${inv.id}/pdf`} className="ghost xs">
                          PDF
                        </a>
                        {inv.status !== 'Paid' && (
                          <button
                            type="button"
                            className="btn xs"
                            onClick={() => setPayingInv(inv)}
                          >
                            Record payment
                          </button>
                        )}
                        {inv.status !== 'Paid' && (
                          <button
                            type="button"
                            className="ghost xs"
                            onClick={async () => {
                              const r = await sendOverdueReminder(inv.id)
                              setNotice(
                                r.sent
                                  ? `Reminder emailed for ${inv.invoice_number}`
                                  : r.error || 'Reminder logged (Resend not configured)'
                              )
                            }}
                          >
                            Remind
                          </button>
                        )}
                        {inv.upi_link && (
                          <a href={inv.upi_link} className="ghost xs">
                            UPI Link
                          </a>
                        )}
                        <button
                          type="button"
                          className="ghost xs danger-text"
                          onClick={async () => {
                            if (!confirm(`Delete invoice ${inv.invoice_number}? This also removes linked payments.`)) return
                            const r = await deleteInvoice(inv.id)
                            if (r.ok) window.location.reload()
                            else setNotice(r.error || 'Could not delete invoice.')
                          }}
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
                {invoices.length === 0 && (
                  <tr>
                    <td colSpan={7} className="muted">
                      No invoices yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'proposals' && (
        <div className="card table-card">
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Proposal #</th>
                  <th>Title</th>
                  <th>Client</th>
                  <th>Valid Until</th>
                  <th>Total</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {proposals.map(p => (
                  <tr key={p.id}>
                    <td>
                      <strong>{p.proposal_number}</strong>
                    </td>
                    <td>{p.title}</td>
                    <td>{p.clientName}</td>
                    <td>{formatDate(p.valid_until)}</td>
                    <td>{formatINR(p.total)}</td>
                    <td>
                      <span className="pill">{p.status}</span>
                    </td>
                    <td>
                      {p.status !== 'accepted' && p.client_id && (
                        <button
                          type="button"
                          className="btn xs"
                          onClick={async () => {
                            const r = await convertProposalToInvoice(p.id)
                            if (r.ok) window.location.reload()
                            else setNotice(r.error || 'Could not convert')
                          }}
                        >
                          Convert to invoice
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
                {proposals.length === 0 && (
                  <tr>
                    <td colSpan={7} className="muted">
                      No proposals yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'payments' && (
        <div className="card table-card">
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Invoice #</th>
                  <th>Client</th>
                  <th>Method</th>
                  <th>Reference</th>
                  <th>Amount</th>
                </tr>
              </thead>
              <tbody>
                {payments.map(p => (
                  <tr key={p.id}>
                    <td>{formatDate(p.payment_date)}</td>
                    <td>
                      <strong>{p.invoice_number}</strong>
                    </td>
                    <td>{p.clientName}</td>
                    <td>{p.method}</td>
                    <td>{p.reference || '—'}</td>
                    <td>
                      <strong>{formatINR(p.amount)}</strong>
                    </td>
                  </tr>
                ))}
                {payments.length === 0 && (
                  <tr>
                    <td colSpan={6} className="muted">
                      No payments recorded yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {payingInv && (
        <div className="modal" onClick={() => setPayingInv(null)}>
          <form
            action={payAct}
            className="card modal-card"
            onClick={e => e.stopPropagation()}
          >
            <div className="row">
              <h2>Record Payment — {payingInv.invoice_number}</h2>
              <button type="button" className="x" onClick={() => setPayingInv(null)}>
                ✕
              </button>
            </div>
            <input type="hidden" name="invoice_id" value={payingInv.id} />
            <label>
              Amount (₹) *
              <input
                name="amount"
                type="number"
                step="0.01"
                defaultValue={Math.max(0, payingInv.total - payingInv.amount_paid)}
                required
              />
            </label>
            <label>
              Payment date
              <input
                name="payment_date"
                type="date"
                defaultValue={new Date().toISOString().slice(0, 10)}
              />
            </label>
            <label>
              Method
              <select name="method" defaultValue="UPI">
                <option value="UPI">UPI</option>
                <option value="Bank Transfer">Bank Transfer</option>
                <option value="Cash">Cash</option>
                <option value="Other">Other</option>
              </select>
            </label>
            <label>
              UTR / Reference
              <input name="reference" placeholder="UTR123456789" />
            </label>
            <label>
              Notes
              <input name="notes" placeholder="Optional note" />
            </label>
            {payState?.error && <p className="err">{payState.error}</p>}
            <button className="btn" disabled={payPending}>
              {payPending ? 'Recording...' : 'Save payment'}
            </button>
          </form>
        </div>
      )}
    </div>
  )
}
