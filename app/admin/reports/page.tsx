import { redirect } from 'next/navigation'
import { admin, isAdminRole, me } from '../../../lib/sb'
import { formatINR } from '../../../lib/format'

export const dynamic = 'force-dynamic'

export default async function ReportsPage() {
  const user = await me()
  if (!user) redirect('/')
  if (!isAdminRole(user.role)) redirect('/admin')

  const db = admin()
  const [{ data: invoices }, { data: payments }, { data: leads }, { data: clients }] =
    await Promise.all([
      db.from('invoices').select('client_id,total,amount_paid,status,issue_date'),
      db.from('payments').select('amount,payment_date,method'),
      db.from('leads').select('source,stage,expected_value'),
      db.from('profiles').select('id,name,email').eq('role', 'client'),
    ])

  const totalBilled = (invoices ?? []).reduce((s, i) => s + Number(i.total || 0), 0)
  const totalCollected = (payments ?? []).reduce((s, p) => s + Number(p.amount || 0), 0)
  const totalOutstanding = Math.max(0, totalBilled - totalCollected)

  // Lead sources breakdown
  const srcMap = new Map<string, { total: number; won: number; value: number }>()
  for (const l of leads ?? []) {
    const src = l.source || 'other'
    const cur = srcMap.get(src) ?? { total: 0, won: 0, value: 0 }
    cur.total += 1
    if (l.stage === 'won') cur.won += 1
    cur.value += Number(l.expected_value || 0)
    srcMap.set(src, cur)
  }

  // Client Lifetime Value (CLV)
  const clvMap = new Map<string, { invoiced: number; paid: number; count: number }>()
  for (const inv of invoices ?? []) {
    const cur = clvMap.get(inv.client_id) ?? { invoiced: 0, paid: 0, count: 0 }
    cur.invoiced += Number(inv.total || 0)
    cur.paid += Number(inv.amount_paid || 0)
    cur.count += 1
    clvMap.set(inv.client_id, cur)
  }
  const clvRows = (clients ?? [])
    .map(c => {
      const s = clvMap.get(c.id) ?? { invoiced: 0, paid: 0, count: 0 }
      return {
        id: c.id,
        name: c.name || c.email || 'Client',
        email: c.email || '',
        ...s,
      }
    })
    .sort((a, b) => b.paid - a.paid)

  return (
    <div>
      <div className="page-head">
        <div>
          <h1>Reports &amp; Exports</h1>
          <p className="muted">Revenue, lead source ROI, and client lifetime value with CSV/Excel export.</p>
        </div>
        <div className="row compact wrap-row">
          <a href="/api/reports/export?type=revenue&format=csv" className="ghost sm">
            Revenue CSV
          </a>
          <a href="/api/reports/export?type=revenue&format=excel" className="ghost sm">
            Revenue Excel
          </a>
          <a href="/api/reports/export?type=leads&format=csv" className="ghost sm">
            Leads CSV
          </a>
          <a href="/api/reports/export?type=clv&format=excel" className="btn sm">
            CLV Excel
          </a>
        </div>
      </div>

      <section className="kpi-grid three">
        <div className="kpi">
          <span className="muted">Total invoiced</span>
          <strong>{formatINR(totalBilled)}</strong>
          <small className="muted">{(invoices ?? []).length} total invoices</small>
        </div>
        <div className="kpi">
          <span className="muted">Total collected</span>
          <strong>{formatINR(totalCollected)}</strong>
          <small className="muted">{(payments ?? []).length} recorded payments</small>
        </div>
        <div className="kpi">
          <span className="muted">Total outstanding</span>
          <strong>{formatINR(totalOutstanding)}</strong>
          <small className="muted">Across open invoices</small>
        </div>
      </section>

      <div className="grid two">
        <div className="card table-card">
          <div className="row">
            <h2>Lead sources performance</h2>
            <a href="/api/reports/export?type=leads&format=excel" className="ghost xs">
              Export Excel
            </a>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Source</th>
                  <th>Leads</th>
                  <th>Won</th>
                  <th>Conv %</th>
                  <th>Expected Value</th>
                </tr>
              </thead>
              <tbody>
                {Array.from(srcMap.entries()).map(([src, s]) => (
                  <tr key={src}>
                    <td>
                      <strong>{src}</strong>
                    </td>
                    <td>{s.total}</td>
                    <td>{s.won}</td>
                    <td>{s.total ? Math.round((s.won / s.total) * 100) : 0}%</td>
                    <td>{formatINR(s.value)}</td>
                  </tr>
                ))}
                {srcMap.size === 0 && (
                  <tr>
                    <td colSpan={5} className="muted">
                      No leads data yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="card table-card">
          <div className="row">
            <h2>Client lifetime value (CLV)</h2>
            <a href="/api/reports/export?type=clv&format=csv" className="ghost xs">
              Export CSV
            </a>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Client</th>
                  <th>Invoices</th>
                  <th>Invoiced</th>
                  <th>Paid</th>
                </tr>
              </thead>
              <tbody>
                {clvRows.map(r => (
                  <tr key={r.id}>
                    <td>
                      <strong>{r.name}</strong>
                      <div className="muted">{r.email}</div>
                    </td>
                    <td>{r.count}</td>
                    <td>{formatINR(r.invoiced)}</td>
                    <td>
                      <strong>{formatINR(r.paid)}</strong>
                    </td>
                  </tr>
                ))}
                {clvRows.length === 0 && (
                  <tr>
                    <td colSpan={4} className="muted">
                      No client billing data yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  )
}
