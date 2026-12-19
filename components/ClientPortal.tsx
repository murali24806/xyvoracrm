'use client'
import { useActionState, useMemo, useState } from 'react'
import {
  clientApproveMilestone,
  logout,
  postProjectComment,
  submitSupportRequest,
  type ActionState,
} from '../app/actions'
import { daysBetween, formatDate, formatDateTime, formatINR } from '../lib/format'
import BrandLogo from './BrandLogo'
import ViewButton from './ViewButton'

export type ClientProject = {
  id: string
  title: string
  status: string
  service_type: string
  start_date: string | null
  deadline: string | null
  progress: number
  notes: string
  hasPrototype: boolean
  timerEnabled: boolean
  timerMinutes: number
  timerExpiresAt: number | null
  timerExpired: boolean
  created_at: string
}

type ClientMilestone = {
  id: string
  project_id: string
  title: string
  description: string
  due_date: string
  status: string
  client_feedback: string
}

type ClientComment = {
  id: string
  project_id: string
  author_name: string
  author_role: string
  body: string
  created_at: string
}

type ClientFile = {
  id: string
  project_id: string | null
  file_name: string
  category: string
  size_bytes: number
  created_at: string
}

type ClientInvoice = {
  id: string
  invoice_number: string
  status: string
  issue_date: string
  due_date: string
  total: number
  amount_paid: number
  payment_link: string
  upi_link: string
}

type ClientRenewal = {
  id: string
  category: string
  service_name: string
  renewal_date: string
  cost: number
  billing_cycle: string
  status: string
}

type ClientTimelineItem = {
  id: string
  activity_type: string
  title: string
  body: string
  created_at: string
}

const FILTERS = ['All', 'Active', 'In review', 'On hold', 'Completed'] as const

function statusTone(status: string) {
  switch (status) {
    case 'Completed':
    case 'Paid':
    case 'approved':
      return 'pill ok'
    case 'In review':
    case 'submitted':
    case 'Partial':
      return 'pill warn'
    case 'Overdue':
    case 'changes_requested':
      return 'pill danger-pill'
    case 'On hold':
      return 'pill hold'
    default:
      return 'pill'
  }
}

export default function ClientPortal({
  name,
  email,
  company,
  projects,
  milestones,
  comments,
  files,
  invoices,
  renewals,
  timeline,
  agencyUpiId,
}: {
  name?: string
  email?: string
  company?: string
  projects: ClientProject[]
  milestones: ClientMilestone[]
  comments: ClientComment[]
  files: ClientFile[]
  invoices: ClientInvoice[]
  renewals: ClientRenewal[]
  timeline: ClientTimelineItem[]
  agencyUpiId: string
}) {
  const [tab, setTab] = useState<'projects' | 'invoices' | 'files' | 'renewals' | 'timeline' | 'support'>('projects')
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>('All')
  const [payNotice, setPayNotice] = useState<string | null>(null)

  const [msState, msAct, msPending] = useActionState<ActionState, FormData>(clientApproveMilestone, null)
  const [cmtState, cmtAct, cmtPending] = useActionState<ActionState, FormData>(postProjectComment, null)
  const [supState, supAct, supPending] = useActionState<ActionState, FormData>(submitSupportRequest, null)

  const watermarkText = `${company || name || email || 'Client'} • XyvorA`

  const stats = useMemo(() => {
    const active = projects.filter(p => p.status === 'Active' || p.status === 'In review')
    const completed = projects.filter(p => p.status === 'Completed').length
    const avg = projects.length
      ? Math.round(projects.reduce((s, p) => s + p.progress, 0) / projects.length)
      : 0
    const outstanding = invoices
      .filter(i => i.status !== 'Paid')
      .reduce((s, i) => s + Math.max(0, i.total - i.amount_paid), 0)
    return { activeCount: active.length, completed, avg, outstanding }
  }, [projects, invoices])

  const visible = useMemo(() => {
    if (filter === 'All') return projects
    return projects.filter(p => p.status === filter)
  }, [projects, filter])

  async function handlePayNow(inv: ClientInvoice) {
    setPayNotice(null)
    if (inv.upi_link) {
      window.location.href = inv.upi_link
      return
    }
    if (inv.payment_link) {
      window.open(inv.payment_link, '_blank', 'noopener,noreferrer')
      return
    }
    setPayNotice(
      agencyUpiId
        ? `Pay via UPI to ${agencyUpiId} for ${inv.invoice_number} (${formatINR(inv.total - inv.amount_paid)}).`
        : 'Download the invoice PDF for bank / UPI payment details.'
    )
  }

  return (
    <div className="wrap client-protected" onContextMenu={e => e.preventDefault()}>
      <header className="top-header">
        <div className="row compact">
          <BrandLogo size="sm" />
          {company && <span className="tag">{company}</span>}
        </div>
        <form action={logout}>
          <button className="ghost sm">Sign out</button>
        </form>
      </header>

      <div className="portal-hero">
        <h1>Welcome{name ? `, ${name}` : ''}</h1>
        <p className="muted">
          Track live progress, approve milestones, download deliverables, preview prototypes, and pay invoices securely.
        </p>
      </div>

      <section className="kpi-grid">
        <div className="kpi">
          <span className="muted">Active projects</span>
          <strong>{stats.activeCount}</strong>
          <small className="muted">In progress or review</small>
        </div>
        <div className="kpi">
          <span className="muted">Completed</span>
          <strong>{stats.completed}</strong>
          <small className="muted">{projects.length} total assigned</small>
        </div>
        <div className="kpi">
          <span className="muted">Overall progress</span>
          <strong>{stats.avg}%</strong>
          <small className="muted">Current milestone average</small>
        </div>
        <div className="kpi">
          <span className="muted">Balance due</span>
          <strong>{formatINR(stats.outstanding)}</strong>
          <small className="muted">{invoices.filter(i => i.status !== 'Paid').length} open invoice(s)</small>
        </div>
      </section>

      <nav className="admin-nav" aria-label="Client Portal Sections">
        <button type="button" className={tab === 'projects' ? 'nav-pill active' : 'nav-pill'} onClick={() => setTab('projects')}>
          Projects ({projects.length})
        </button>
        <button type="button" className={tab === 'invoices' ? 'nav-pill active' : 'nav-pill'} onClick={() => setTab('invoices')}>
          Invoices ({invoices.length})
        </button>
        <button type="button" className={tab === 'files' ? 'nav-pill active' : 'nav-pill'} onClick={() => setTab('files')}>
          Files ({files.length})
        </button>
        <button type="button" className={tab === 'renewals' ? 'nav-pill active' : 'nav-pill'} onClick={() => setTab('renewals')}>
          Renewals ({renewals.length})
        </button>
        <button type="button" className={tab === 'timeline' ? 'nav-pill active' : 'nav-pill'} onClick={() => setTab('timeline')}>
          Timeline
        </button>
        <button type="button" className={tab === 'support' ? 'nav-pill active' : 'nav-pill'} onClick={() => setTab('support')}>
          Support
        </button>
      </nav>

      {msState?.ok && <p className="ok-text">{msState.message}</p>}
      {cmtState?.ok && <p className="ok-text">{cmtState.message}</p>}
      {payNotice && <div className="alert">{payNotice}</div>}

      {tab === 'projects' && (
        <>
          {projects.length > 0 && (
            <div className="filter-bar">
              <div className="chips">
                {FILTERS.map(f => (
                  <button
                    key={f}
                    type="button"
                    className={filter === f ? 'chip active' : 'chip'}
                    onClick={() => setFilter(f)}
                  >
                    {f}
                  </button>
                ))}
              </div>
            </div>
          )}

          {!visible.length ? (
            <div className="card">
              <p className="muted">
                {projects.length ? `No projects with status "${filter}".` : 'No projects assigned yet.'}
              </p>
            </div>
          ) : (
            <div className="stack">
              {visible.map(p => {
                const pMilestones = milestones.filter(m => m.project_id === p.id)
                const pComments = comments.filter(c => c.project_id === p.id)
                const pFiles = files.filter(f => f.project_id === p.id)
                return (
                  <section className="card client-card" key={p.id}>
                    <div className="row">
                      <div>
                        <h2>{p.title}</h2>
                        <small className="muted">
                          {p.service_type}
                          {p.deadline ? ` • Target ${formatDate(p.deadline)}` : ''}
                        </small>
                      </div>
                      <span className={statusTone(p.status)}>{p.status}</span>
                    </div>
                    <div className="bar" role="progressbar" aria-valuenow={p.progress} aria-valuemin={0} aria-valuemax={100}>
                      <i style={{ width: `${p.progress}%` }} />
                    </div>
                    <div className="row">
                      <span className="muted">{p.progress}% complete</span>
                      {p.created_at && <span className="muted">Started {formatDate(p.created_at)}</span>}
                    </div>
                    {p.notes && (
                      <div className="note-box">
                        <span className="note-label">Latest update</span>
                        <p>{p.notes}</p>
                      </div>
                    )}

                    {p.hasPrototype && (
                      <div className="card-actions row wrap-row">
                        <ViewButton
                          id={p.id}
                          title={p.title}
                          watermarkText={watermarkText}
                          timerEnabled={p.timerEnabled}
                          timerMinutes={p.timerMinutes}
                          timerExpiresAt={p.timerExpiresAt}
                          timerExpired={p.timerExpired}
                        />
                        {p.timerEnabled && (
                          <span className={p.timerExpired ? 'tag danger-tag' : 'tag'}>
                            {p.timerExpired
                              ? 'Preview window ended'
                              : p.timerExpiresAt
                                ? 'Timed preview active'
                                : `${p.timerMinutes} min preview limit`}
                          </span>
                        )}
                      </div>
                    )}

                    {pMilestones.length > 0 && (
                      <div className="portal-subsection">
                        <h3>Milestones &amp; approvals</h3>
                        <div className="stack-list">
                          {pMilestones.map(m => (
                            <div key={m.id} className="milestone-box">
                              <div className="row">
                                <div>
                                  <strong>{m.title}</strong>
                                  <small className="muted">Due {formatDate(m.due_date)}</small>
                                </div>
                                <span className={statusTone(m.status)}>{m.status.replace('_', ' ')}</span>
                              </div>
                              {m.status !== 'approved' && m.status !== 'completed' && (
                                <form action={msAct} className="row compact wrap-row">
                                  <input type="hidden" name="milestone_id" value={m.id} />
                                  <input name="feedback" placeholder="Optional note or change request..." />
                                  <button name="decision" value="approved" className="btn xs" disabled={msPending}>
                                    Approve
                                  </button>
                                  <button name="decision" value="changes_requested" className="ghost xs" disabled={msPending}>
                                    Request changes
                                  </button>
                                </form>
                              )}
                              {m.client_feedback && (
                                <small className="muted">Your note: {m.client_feedback}</small>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {pFiles.length > 0 && (
                      <div className="portal-subsection">
                        <h3>Project deliverables</h3>
                        <div className="row compact wrap-row">
                          {pFiles.map(f => (
                            <a key={f.id} href={`/api/files/${f.id}/download`} className="ghost sm">
                              ↓ {f.file_name}
                            </a>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="portal-subsection">
                      <h3>Project discussion ({pComments.length})</h3>
                      <form action={cmtAct} className="row compact">
                        <input type="hidden" name="project_id" value={p.id} />
                        <input name="body" placeholder="Ask a question or leave feedback..." required />
                        <button className="btn sm" disabled={cmtPending}>
                          Send
                        </button>
                      </form>
                      <div className="stack-list">
                        {pComments.slice(0, 5).map(c => (
                          <div key={c.id} className="timeline-item">
                            <div className="row">
                              <strong>{c.author_name}</strong>
                              <small className="muted">{formatDateTime(c.created_at)}</small>
                            </div>
                            <p>{c.body}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  </section>
                )
              })}
            </div>
          )}
        </>
      )}

      {tab === 'invoices' && (
        <div className="card table-card">
          <h2>Your invoices</h2>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Invoice #</th>
                  <th>Due Date</th>
                  <th>Total</th>
                  <th>Paid</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {invoices.map(inv => {
                  const balance = Math.max(0, inv.total - inv.amount_paid)
                  return (
                    <tr key={inv.id}>
                      <td>
                        <strong>{inv.invoice_number}</strong>
                        <div className="muted">Issued {formatDate(inv.issue_date)}</div>
                      </td>
                      <td>{formatDate(inv.due_date)}</td>
                      <td>
                        <strong>{formatINR(inv.total)}</strong>
                      </td>
                      <td>{formatINR(inv.amount_paid)}</td>
                      <td>
                        <span className={statusTone(inv.status)}>{inv.status}</span>
                      </td>
                      <td>
                        <div className="row compact wrap-row">
                          <a href={`/api/invoices/${inv.id}/pdf`} className="ghost sm">
                            Download PDF
                          </a>
                          {inv.status !== 'Paid' && balance > 0 && (
                            <button
                              type="button"
                              className="btn sm"
                              onClick={() => handlePayNow(inv)}
                            >
                              {`Pay via UPI (${formatINR(balance)})`}
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  )
                })}
                {invoices.length === 0 && (
                  <tr>
                    <td colSpan={6} className="muted">
                      No invoices issued yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'files' && (
        <div className="card">
          <h2>Files &amp; deliverables</h2>
          <div className="stack-list">
            {files.map(f => (
              <div key={f.id} className="attention-item">
                <div>
                  <strong>{f.file_name}</strong>
                  <small className="muted">
                    {f.category} • {Math.max(1, Math.round((f.size_bytes || 0) / 1024))} KB • {formatDate(f.created_at)}
                  </small>
                </div>
                <a href={`/api/files/${f.id}/download`} className="btn sm">
                  Download
                </a>
              </div>
            ))}
            {files.length === 0 && <p className="muted">No files shared yet.</p>}
          </div>
        </div>
      )}

      {tab === 'renewals' && (
        <div className="card">
          <h2>Domains, hosting &amp; retainers</h2>
          <div className="stack-list">
            {renewals.map(r => {
              const d = daysBetween(r.renewal_date)
              return (
                <div key={r.id} className="attention-item">
                  <div>
                    <strong>
                      {r.category}: {r.service_name}
                    </strong>
                    <small className="muted">
                      Renews {formatDate(r.renewal_date)} ({d !== null && d >= 0 ? `in ${d} day(s)` : 'due'}) • {formatINR(r.cost)} / {r.billing_cycle}
                    </small>
                  </div>
                  <span className="pill">{r.status}</span>
                </div>
              )
            })}
            {renewals.length === 0 && <p className="muted">No active domain or hosting renewals tracked.</p>}
          </div>
        </div>
      )}

      {tab === 'timeline' && (
        <div className="card">
          <h2>Project &amp; account timeline</h2>
          <div className="timeline-list">
            {timeline.map(t => (
              <div key={t.id} className="timeline-item">
                <div className="row">
                  <span className="tag">{t.activity_type}</span>
                  <small className="muted">{formatDateTime(t.created_at)}</small>
                </div>
                <strong>{t.title}</strong>
                {t.body && <p className="muted">{t.body}</p>}
              </div>
            ))}
            {timeline.length === 0 && <p className="muted">No timeline events yet.</p>}
          </div>
        </div>
      )}

      {tab === 'support' && (
        <form action={supAct} className="card">
          <h2>Request support or changes</h2>
          <p className="muted">Need an update, domain help, or extra preview access? Send a request directly to XyvorA.</p>
          <label>
            Related project (optional)
            <select name="project_id" defaultValue="">
              <option value="">General inquiry</option>
              {projects.map(p => (
                <option key={p.id} value={p.id}>
                  {p.title}
                </option>
              ))}
            </select>
          </label>
          <label>
            Subject *
            <input name="subject" placeholder="Need domain DNS update / extend preview" required />
          </label>
          <label>
            Details *
            <textarea name="message" rows={4} placeholder="Describe what you need..." required />
          </label>
          {supState?.error && <p className="err">{supState.error}</p>}
          {supState?.ok && <p className="ok-text">{supState.message}</p>}
          <button className="btn" disabled={supPending}>
            {supPending ? 'Sending...' : 'Submit support request'}
          </button>
        </form>
      )}
    </div>
  )
}
