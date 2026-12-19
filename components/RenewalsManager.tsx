'use client'
import { useActionState, useState } from 'react'
import {
  createRenewal,
  deleteRenewal,
  markRenewalRenewed,
  sendRenewalInvoice,
} from '../lib/actions/finance'
import type { ActionState } from '../app/actions'
import { daysBetween, formatDate, formatINR } from '../lib/format'

export type RenewalRow = {
  id: string
  client_id: string
  clientName: string
  category: string
  service_name: string
  provider: string
  renewal_date: string
  cost: number
  billing_cycle: string
  auto_remind: boolean
  status: string
}

export default function RenewalsManager({
  renewals,
  clients,
  isAdmin,
}: {
  renewals: RenewalRow[]
  clients: { id: string; name: string }[]
  isAdmin: boolean
}) {
  const [showAdd, setShowAdd] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const [state, act, pending] = useActionState<ActionState, FormData>(
    async (prev, fd) => {
      const res = await createRenewal(prev, fd)
      if (res?.ok) setShowAdd(false)
      return res
    },
    null
  )

  return (
    <div>
      <div className="page-head">
        <div>
          <h1>Renewals &amp; Retainers</h1>
          <p className="muted">
            Domains, hosting, SSL certificates &amp; maintenance retainers with 30 / 7 / 1 day reminders.
          </p>
        </div>
        <button type="button" className="btn sm" onClick={() => setShowAdd(v => !v)}>
          {showAdd ? 'Close form' : '+ Add renewal'}
        </button>
      </div>

      {notice && <p className="ok-text">{notice}</p>}
      {state?.ok && <p className="ok-text">{state.message}</p>}

      {showAdd && (
        <form action={act} className="card">
          <h2>Track renewal / retainer</h2>
          <div className="grid two tight">
            <label>
              Client *
              <select name="client_id" required defaultValue="">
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
              Category
              <select name="category" defaultValue="Domain">
                <option value="Domain">Domain</option>
                <option value="Hosting">Hosting</option>
                <option value="SSL">SSL</option>
                <option value="Maintenance">Maintenance</option>
              </select>
            </label>
            <label>
              Service name *
              <input name="service_name" placeholder="xyvora.in / Vercel Pro" required />
            </label>
            <label>
              Provider
              <input name="provider" placeholder="GoDaddy / Cloudflare / AWS" />
            </label>
            <label>
              Renewal date *
              <input name="renewal_date" type="date" required />
            </label>
            <label>
              Cost (₹)
              <input name="cost" type="number" min="0" step="100" defaultValue="1500" />
            </label>
            <label>
              Billing cycle
              <select name="billing_cycle" defaultValue="yearly">
                <option value="yearly">Yearly</option>
                <option value="quarterly">Quarterly</option>
                <option value="monthly">Monthly</option>
              </select>
            </label>
            <label className="check-label">
              <input type="checkbox" name="auto_remind" defaultChecked />
              <span>Auto-remind at 30, 7, 1 day(s)</span>
            </label>
          </div>
          {state?.error && <p className="err">{state.error}</p>}
          <button className="btn" disabled={pending}>
            {pending ? 'Saving...' : 'Save renewal'}
          </button>
        </form>
      )}

      <div className="card table-card">
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Service</th>
                <th>Client</th>
                <th>Category</th>
                <th>Renewal Date</th>
                <th>Cost</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {renewals.map(r => {
                const days = daysBetween(r.renewal_date)
                return (
                  <tr key={r.id}>
                    <td>
                      <strong>{r.service_name}</strong>
                      {r.provider && <div className="muted">{r.provider}</div>}
                    </td>
                    <td>{r.clientName}</td>
                    <td>{r.category}</td>
                    <td>
                      {formatDate(r.renewal_date)}
                      {days !== null && (
                        <div className={days <= 7 ? 'err' : 'muted'}>
                          {days <= 0 ? 'Due / Overdue' : `${days} day(s) left`}
                        </div>
                      )}
                    </td>
                    <td>
                      {formatINR(r.cost)} <small className="muted">/ {r.billing_cycle}</small>
                    </td>
                    <td>
                      <span className="pill">{r.status}</span>
                    </td>
                    <td>
                      <div className="row compact wrap-row">
                        {isAdmin && (
                          <button
                            type="button"
                            className="btn xs"
                            onClick={async () => {
                              const res = await sendRenewalInvoice(r.id)
                              if (res.ok) {
                                setNotice(`Created renewal invoice ${res.invoiceNumber}`)
                              } else {
                                setNotice(res.error || 'Could not create invoice')
                              }
                            }}
                          >
                            Send renewal invoice
                          </button>
                        )}
                        <button
                          type="button"
                          className="ghost xs"
                          onClick={async () => {
                            await markRenewalRenewed(r.id)
                            window.location.reload()
                          }}
                        >
                          Mark renewed
                        </button>
                        <button
                          type="button"
                          className="ghost xs danger-text"
                          onClick={async () => {
                            await deleteRenewal(r.id)
                            window.location.reload()
                          }}
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                )
              })}
              {renewals.length === 0 && (
                <tr>
                  <td colSpan={7} className="muted">
                    No renewals tracked yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
