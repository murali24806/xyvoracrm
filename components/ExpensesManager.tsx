'use client'
import { useActionState, useState } from 'react'
import { createExpense, deleteExpense } from '../lib/actions/tiers'
import type { ActionState } from '../app/actions'
import { formatDate, formatINR } from '../lib/format'

const CATEGORIES = ['Software', 'Hosting', 'Freelancer Payout', 'Ads', 'Tools', 'Office', 'Misc'] as const

export default function ExpensesManager({
  expenses,
  projects,
  totalRevenue,
  totalExpenses,
}: {
  expenses: {
    id: string
    category: string
    vendor: string
    amount: number
    gst_amount: number
    expense_date: string
    projectTitle: string
    notes: string
  }[]
  projects: { id: string; title: string }[]
  totalRevenue: number
  totalExpenses: number
}) {
  const [showAdd, setShowAdd] = useState(false)
  const [state, act, pending] = useActionState<ActionState, FormData>(
    async (prev, fd) => {
      const res = await createExpense(prev, fd)
      if (res?.ok) setShowAdd(false)
      return res
    },
    null
  )

  const netProfit = totalRevenue - totalExpenses
  const marginPct = totalRevenue > 0 ? Math.round((netProfit / totalRevenue) * 100) : 0

  return (
    <div>
      <div className="page-head">
        <div>
          <h1>Expenses &amp; Profit</h1>
          <p className="muted">Track agency expenses, net profit, profit margin &amp; project costs.</p>
        </div>
        <button type="button" className="btn sm" onClick={() => setShowAdd(v => !v)}>
          {showAdd ? 'Close form' : '+ Add expense'}
        </button>
      </div>

      <section className="kpi-grid">
        <div className="kpi">
          <span className="muted">Total Revenue</span>
          <strong>{formatINR(totalRevenue)}</strong>
          <small className="muted">Recorded payments</small>
        </div>
        <div className="kpi">
          <span className="muted">Total Expenses</span>
          <strong>{formatINR(totalExpenses)}</strong>
          <small className="muted">{expenses.length} entries</small>
        </div>
        <div className="kpi">
          <span className="muted">Net Profit</span>
          <strong className={netProfit >= 0 ? 'ok-text' : 'err'}>{formatINR(netProfit)}</strong>
          <small className="muted">Revenue minus expenses</small>
        </div>
        <div className="kpi">
          <span className="muted">Profit Margin</span>
          <strong>{marginPct}%</strong>
          <small className="muted">Overall agency margin</small>
        </div>
      </section>

      {state?.ok && <p className="ok-text">{state.message}</p>}

      {showAdd && (
        <form action={act} className="card">
          <h2>Record expense</h2>
          <div className="grid two tight">
            <label>
              Category
              <select name="category" defaultValue="Software">
                {CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
              </select>
            </label>
            <label>
              Vendor
              <input name="vendor" placeholder="Vercel / Figma / Freelancer name" />
            </label>
            <label>
              Amount (₹) *
              <input name="amount" type="number" min="1" step="0.01" required />
            </label>
            <label>
              GST Input (₹)
              <input name="gst_amount" type="number" min="0" step="0.01" defaultValue="0" />
            </label>
            <label>
              Date
              <input name="expense_date" type="date" defaultValue={new Date().toISOString().slice(0, 10)} />
            </label>
            <label>
              Link to project (optional)
              <select name="project_id" defaultValue="">
                <option value="">General agency expense</option>
                {projects.map(p => <option key={p.id} value={p.id}>{p.title}</option>)}
              </select>
            </label>
          </div>
          <label>
            Notes
            <input name="notes" placeholder="Purpose or invoice reference" />
          </label>
          {state?.error && <p className="err">{state.error}</p>}
          <button className="btn" disabled={pending}>
            {pending ? 'Saving...' : 'Save expense'}
          </button>
        </form>
      )}

      <div className="card table-card">
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Date</th>
                <th>Category</th>
                <th>Vendor</th>
                <th>Project</th>
                <th>Amount</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {expenses.map(e => (
                <tr key={e.id}>
                  <td>{formatDate(e.expense_date)}</td>
                  <td><span className="tag">{e.category}</span></td>
                  <td>
                    <strong>{e.vendor || '—'}</strong>
                    {e.notes && <div className="muted">{e.notes}</div>}
                  </td>
                  <td>{e.projectTitle || 'General'}</td>
                  <td><strong>{formatINR(e.amount)}</strong></td>
                  <td>
                    <button
                      type="button"
                      className="ghost xs danger-text"
                      onClick={async () => {
                        await deleteExpense(e.id)
                        window.location.reload()
                      }}
                    >
                      Delete
                    </button>
                  </td>
                </tr>
              ))}
              {expenses.length === 0 && (
                <tr><td colSpan={6} className="muted">No expenses recorded yet.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
