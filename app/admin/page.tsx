import Link from 'next/link'
import { redirect } from 'next/navigation'
import { admin, isAdminRole, isManagerOrAdmin, isStaffRole, me } from '../../lib/sb'
import { daysBetween, formatDate, formatINR } from '../../lib/format'
import { DonutPieChart, RevenueBarChart } from '../../components/Charts'
import RoleBannerSlider from '../../components/RoleBannerSlider'
import TimeGreeting from '../../components/TimeGreeting'
import { QuickActionBar, RemindersList } from '../../components/DashboardQuickActions'

export const dynamic = 'force-dynamic'

export default async function AdminDashboardPage() {
  const user = await me()
  if (!user) redirect('/')
  if (!isStaffRole(user.role)) redirect('/dashboard')

  const db = admin()
  const isAdmin = isAdminRole(user.role)
  const isMgr = isManagerOrAdmin(user.role)
  const todayStr = new Date().toISOString().slice(0, 10)
  const monthPrefix = todayStr.slice(0, 7)

  const [
    { data: allProjects },
    { data: myMemberships },
    { data: leads },
    { data: invoices },
    { data: payments },
    { data: renewals },
    { data: reminders },
    { data: activities },
  ] = await Promise.all([
    db.from('projects').select('*'),
    user.role === 'member'
      ? db.from('project_members').select('project_id').eq('user_id', user.id)
      : Promise.resolve({ data: [] as { project_id: string }[] }),
    isMgr
      ? db.from('leads').select('id,name,company,source,stage,expected_value,next_follow_up,created_at')
      : Promise.resolve({ data: [] }),
    isAdmin
      ? db.from('invoices').select('id,invoice_number,client_id,project_id,total,amount_paid,status,due_date')
      : Promise.resolve({ data: [] }),
    isAdmin
      ? db.from('payments').select('amount,payment_date,invoice_id')
      : Promise.resolve({ data: [] }),
    isMgr
      ? db.from('renewals').select('id,service_name,category,renewal_date,cost,status,client_id')
      : Promise.resolve({ data: [] }),
    db
      .from('reminders')
      .select('id,title,due_date,completed,entity_type,assigned_to')
      .eq('completed', false)
      .order('due_date')
      .limit(8),
    db
      .from('activities')
      .select('id,title,activity_type,actor_name,created_at')
      .order('created_at', { ascending: false })
      .limit(8),
  ])

  const assignedSet = new Set((myMemberships ?? []).map(m => m.project_id))
  const visibleProjects =
    user.role === 'member'
      ? (allProjects ?? []).filter(p => assignedSet.has(p.id))
      : allProjects ?? []

  // KPIs
  const revenueThisMonth = (payments ?? [])
    .filter(p => String(p.payment_date ?? '').startsWith(monthPrefix))
    .reduce((sum, p) => sum + Number(p.amount || 0), 0)

  const totalUnpaidInvoices = (invoices ?? [])
    .filter(i => i.status !== 'Paid')
    .reduce((sum, i) => sum + Math.max(0, Number(i.total || 0) - Number(i.amount_paid || 0)), 0)

  // Compute pending amount per project from project budget minus paid invoices
  const projectBilling = visibleProjects.map(p => {
    const budget = Number(p.budget || 0)
    const projInvoices = (invoices ?? []).filter(i => i.project_id === p.id)
    const billed = projInvoices.reduce((s, i) => s + Number(i.total || 0), 0)
    const paid = projInvoices.reduce((s, i) => s + Number(i.amount_paid || 0), 0)
    const pending = Math.max(0, Math.max(budget, billed) - paid)
    return {
      id: p.id,
      title: p.title,
      status: p.status || 'Active',
      budget,
      billed,
      paid,
      pending,
      invoiceCount: projInvoices.length,
    }
  })

  const totalProjectValue = projectBilling.reduce((s, p) => s + p.budget, 0)
  const totalProjectPaid = projectBilling.reduce((s, p) => s + p.paid, 0)
  const totalProjectPending = projectBilling.reduce((s, p) => s + p.pending, 0)
  const standaloneInvoicePending = (invoices ?? [])
    .filter(i => !i.project_id && i.status !== 'Paid')
    .reduce((s, i) => s + Math.max(0, Number(i.total || 0) - Number(i.amount_paid || 0)), 0)

  const outstandingPayments = Math.max(totalUnpaidInvoices, totalProjectPending + standaloneInvoicePending)

  const activeLeads = (leads ?? []).filter(l => l.stage !== 'won' && l.stage !== 'lost')
  const pipelineValue = activeLeads.reduce((sum, l) => sum + Number(l.expected_value || 0), 0)
  const totalLeadsCount = (leads ?? []).length
  const wonLeadsCount = (leads ?? []).filter(l => l.stage === 'won').length
  const conversionRate = totalLeadsCount ? Math.round((wonLeadsCount / totalLeadsCount) * 100) : 0

  const activeProjectsCount = visibleProjects.filter(
    p => p.status === 'Active' || p.status === 'In review'
  ).length

  const renewalsDue30 = (renewals ?? []).filter(r => {
    if (r.status === 'cancelled') return false
    const d = daysBetween(r.renewal_date)
    return d !== null && d <= 30
  })

  // Charts: Revenue last 6 months
  const monthBuckets: { key: string; label: string; value: number }[] = []
  const now = new Date()
  for (let i = 5; i >= 0; i--) {
    const dt = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1))
    const key = dt.toISOString().slice(0, 7)
    const label = new Intl.DateTimeFormat('en-IN', { month: 'short', timeZone: 'UTC' }).format(dt)
    const val = (payments ?? [])
      .filter(p => String(p.payment_date ?? '').startsWith(key))
      .reduce((s, p) => s + Number(p.amount || 0), 0)
    monthBuckets.push({ key, label, value: val })
  }

  // Leads by source
  const sourceCounts = new Map<string, number>()
  for (const l of leads ?? []) {
    const src = l.source || 'other'
    sourceCounts.set(src, (sourceCounts.get(src) ?? 0) + 1)
  }
  const sourceData = Array.from(sourceCounts.entries()).map(([label, value]) => ({ label, value }))

  // Projects by status
  const projStatusMap = new Map<string, number>()
  for (const p of visibleProjects) {
    const st = p.status || 'Active'
    projStatusMap.set(st, (projStatusMap.get(st) ?? 0) + 1)
  }
  const statusColors: Record<string, string> = {
    Active: '#0f766e',
    'In review': '#d97706',
    'On hold': '#64748b',
    Completed: '#16a34a',
  }
  const projectStatusData = Array.from(projStatusMap.entries()).map(([label, value]) => ({
    label,
    value,
    color: statusColors[label] ?? '#0f766e',
  }))

  // Needs Attention items
  const overdueInvoices = (invoices ?? []).filter(
    i => i.status === 'Overdue' || (i.status !== 'Paid' && i.due_date && i.due_date < todayStr)
  )
  const pendingInvoices = (invoices ?? []).filter(i => {
    const bal = Math.max(0, Number(i.total || 0) - Number(i.amount_paid || 0))
    return i.status !== 'Paid' && bal > 0
  })
  const staleLeads = activeLeads.filter(l => {
    const ref = l.next_follow_up || l.created_at
    const d = daysBetween(ref)
    return d !== null && d <= -7
  })
  const overdueProjects = visibleProjects.filter(
    p => p.status !== 'Completed' && p.deadline && p.deadline < todayStr
  )

  const visibleReminders =
    user.role === 'member'
      ? (reminders ?? []).filter(r => r.assigned_to === user.id)
      : reminders ?? []

  return (
    <div>
      <div className="page-head">
        <div>
          {isAdmin ? (
            <h1>Dashboard</h1>
          ) : (
            <TimeGreeting name={user.name} fallback={user.role === 'manager' ? 'Manager' : 'there'} />
          )}
          <p className="muted">Live overview of pipeline, projects, billing, and urgent follow-ups.</p>
        </div>
        <QuickActionBar canManageLeadsClients={isMgr} canManageInvoices={isAdmin} />
      </div>

      {(user.role === 'manager' || user.role === 'member') && (
        <RoleBannerSlider role={user.role} />
      )}

      <section className="kpi-grid">
        {isAdmin && (
          <>
            <div className="kpi">
              <span className="muted">Revenue this month</span>
              <strong>{formatINR(revenueThisMonth)}</strong>
              <small className="muted">Recorded payments</small>
            </div>
            <div className="kpi">
              <span className="muted">Pending / Outstanding</span>
              <strong>{formatINR(outstandingPayments)}</strong>
              <small className="muted">
                {totalProjectValue > 0
                  ? `Project value ${formatINR(totalProjectValue)} • Paid ${formatINR(totalProjectPaid)}`
                  : `${overdueInvoices.length} overdue invoice(s)`}
              </small>
            </div>
          </>
        )}

        {isMgr && (
          <>
            <div className="kpi">
              <span className="muted">Pipeline value</span>
              <strong>{formatINR(pipelineValue)}</strong>
              <small className="muted">{activeLeads.length} open leads</small>
            </div>
            <div className="kpi">
              <span className="muted">Lead conversion rate</span>
              <strong>{conversionRate}%</strong>
              <small className="muted">
                {wonLeadsCount} won of {totalLeadsCount}
              </small>
            </div>
          </>
        )}

        <div className="kpi">
          <span className="muted">Active projects</span>
          <strong>{activeProjectsCount}</strong>
          <small className="muted">{visibleProjects.length} total visible</small>
        </div>

        {isMgr && (
          <div className="kpi">
            <span className="muted">Renewals due (30d)</span>
            <strong>{renewalsDue30.length}</strong>
            <small className="muted">Domains, hosting &amp; retainers</small>
          </div>
        )}
      </section>

      <section className="grid charts-grid">
        {isAdmin && (
          <DonutPieChart
            title="Billing breakdown"
            centerLabel="Total"
            formatValue={v => formatINR(v)}
            data={[
              { label: 'Paid', value: totalProjectPaid, color: '#10b981' },
              { label: 'Pending', value: outstandingPayments, color: '#f59e0b' },
            ]}
          />
        )}
        <DonutPieChart
          title="Projects by status"
          centerLabel="Projects"
          data={projectStatusData}
        />
        {isMgr && (
          <DonutPieChart
            title="Leads by source"
            centerLabel="Leads"
            data={sourceData}
          />
        )}
        {isAdmin && <RevenueBarChart data={monthBuckets} />}
      </section>

      {isAdmin && projectBilling.length > 0 && (
        <section className="card table-card">
          <div className="row wrap-row">
            <div>
              <h2>Project Pending Amounts &amp; Bills</h2>
              <small className="muted">
                Calculated from each project&apos;s value minus paid invoices. Click to update bills or generate/edit payment splits.
              </small>
            </div>
            <Link href="/admin/invoices" className="btn sm">
              Manage all bills
            </Link>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Project</th>
                  <th>Status</th>
                  <th>Project Value</th>
                  <th>Billed</th>
                  <th>Paid</th>
                  <th>Pending</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {projectBilling.map(p => (
                  <tr key={p.id}>
                    <td>
                      <Link href={`/admin/projects/${p.id}`}>
                        <strong>{p.title}</strong>
                      </Link>
                    </td>
                    <td><span className="tag">{p.status}</span></td>
                    <td>{formatINR(p.budget)}</td>
                    <td>{formatINR(p.billed)} ({p.invoiceCount})</td>
                    <td>{formatINR(p.paid)}</td>
                    <td>
                      <strong className={p.pending > 0 ? 'err' : 'ok-text'}>
                        {formatINR(p.pending)}
                      </strong>
                    </td>
                    <td>
                      <div className="row compact">
                        <Link href={`/admin/projects/${p.id}`} className="ghost sm">
                          Update bill
                        </Link>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <section className="grid two">
        <div className="card">
          <div className="row">
            <h2>Needs attention</h2>
            <span className="tag">
              {pendingInvoices.length + staleLeads.length + overdueProjects.length + renewalsDue30.length} items
            </span>
          </div>

          <div className="stack-list">
            {isAdmin && pendingInvoices.map(inv => {
              const isOverdue = inv.status === 'Overdue' || (inv.due_date && inv.due_date < todayStr)
              const bal = Math.max(0, Number(inv.total) - Number(inv.amount_paid || 0))
              return (
                <Link
                  key={inv.id}
                  href={`/invoice/${inv.id}`}
                  className={isOverdue ? 'attention-item danger' : 'attention-item warn'}
                >
                  <div>
                    <strong>
                      {isOverdue ? 'Overdue' : 'Pending payment'}: {inv.invoice_number}
                    </strong>
                    <small className="muted">
                      Due {formatDate(inv.due_date)} • Balance {formatINR(bal)}
                    </small>
                  </div>
                  <span className={isOverdue ? 'pill danger-pill' : 'pill warn'}>
                    {isOverdue ? 'Overdue' : inv.status}
                  </span>
                </Link>
              )
            })}

            {staleLeads.map(l => (
              <Link key={l.id} href="/admin/leads" className="attention-item warn">
                <div>
                  <strong>Lead needs follow-up: {l.name}</strong>
                  <small className="muted">
                    {l.company || 'No company'} • Stage: {l.stage}
                  </small>
                </div>
                <span className="pill warn">7+ days</span>
              </Link>
            ))}

            {overdueProjects.map(p => (
              <Link key={p.id} href={`/admin/projects/${p.id}`} className="attention-item warn">
                <div>
                  <strong>Project past deadline: {p.title}</strong>
                  <small className="muted">Deadline was {formatDate(p.deadline)}</small>
                </div>
                <span className="pill warn">Late</span>
              </Link>
            ))}

            {renewalsDue30.map(r => {
              const d = daysBetween(r.renewal_date) ?? 0
              return (
                <Link key={r.id} href="/admin/renewals" className="attention-item">
                  <div>
                    <strong>
                      {r.category}: {r.service_name}
                    </strong>
                    <small className="muted">
                      Renews {formatDate(r.renewal_date)} ({d <= 0 ? 'due now' : `in ${d}d`})
                    </small>
                  </div>
                  <span className="tag">{formatINR(r.cost)}</span>
                </Link>
              )
            })}

            {pendingInvoices.length === 0 &&
              staleLeads.length === 0 &&
              overdueProjects.length === 0 &&
              renewalsDue30.length === 0 && (
                <p className="muted">All clear — nothing urgent right now.</p>
              )}
          </div>
        </div>

        <div className="card">
          <div className="row">
            <h2>Follow-up tasks &amp; recent activity</h2>
            <span className="muted">{visibleReminders.length} due</span>
          </div>

          <RemindersList
            items={visibleReminders.map(r => ({
              id: r.id,
              title: r.title,
              dueDate: formatDate(r.due_date),
              completed: Boolean(r.completed),
              entityType: r.entity_type,
            }))}
          />

          <div className="divider" />
          <h3>Recent activity</h3>
          <div className="stack-list">
            {(activities ?? []).slice(0, 5).map(a => (
              <div key={a.id} className="activity-mini">
                <strong>{a.title}</strong>
                <small className="muted">
                  {a.actor_name || 'System'} • {formatDate(a.created_at)}
                </small>
              </div>
            ))}
            {(activities ?? []).length === 0 && <p className="muted">No activity logged yet.</p>}
          </div>
        </div>
      </section>
    </div>
  )
}
