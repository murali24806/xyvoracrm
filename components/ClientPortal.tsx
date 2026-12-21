'use client'
import dynamic from 'next/dynamic'
import { useActionState, useEffect, useMemo, useState } from 'react'
import { clearDashCache } from '../lib/dash-cache'
import {
  clientApproveMilestone,
  logout,
  postProjectComment,
  submitSupportRequest,
  updateOwnProfile,
  type ActionState,
} from '../app/actions'
import { daysBetween, formatDate, formatDateTime, formatINR } from '../lib/format'
import BrandLogo from './BrandLogo'
import NavIcon from './NavIcon'
import TimeGreeting from './TimeGreeting'
import ViewButton from './ViewButton'

const ClientBannerSlider = dynamic(() => import('./ClientBannerSlider'), {
  loading: () => <div className="skeleton skeleton-banner" />,
})
import {
  ClientContractsTab,
  ClientFileUploadBox,
  ClientOnboardingChecklist,
  ClientTicketsSection,
  PaymentProofModal,
} from './ClientPortalExtras'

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
  profile,
  contracts,
  tickets,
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
  profile: {
    name: string
    email: string
    company: string
    phone: string
    gstNumber: string
    website: string
    industry: string
    address: string
    avatarUrl: string
  }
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
}) {
  const [tab, setTab] = useState<'projects' | 'invoices' | 'files' | 'contracts' | 'renewals' | 'timeline' | 'support' | 'profile'>('projects')
  const [menuOpen, setMenuOpen] = useState(false)
  const [proofInv, setProofInv] = useState<{ id: string; invoice_number: string; balance: number } | null>(null)
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>('All')
  const [payNotice, setPayNotice] = useState<string | null>(null)
  const [avatarUrl, setAvatarUrl] = useState(profile.avatarUrl)
  const [avatarUploading, setAvatarUploading] = useState(false)
  const [avatarMsg, setAvatarMsg] = useState<{ ok?: boolean; text: string } | null>(null)

  const [msState, msAct, msPending] = useActionState<ActionState, FormData>(clientApproveMilestone, null)
  const [cmtState, cmtAct, cmtPending] = useActionState<ActionState, FormData>(postProjectComment, null)
  const [supState, supAct, supPending] = useActionState<ActionState, FormData>(submitSupportRequest, null)
  const [profState, profAct, profPending] = useActionState<ActionState, FormData>(updateOwnProfile, null)

  const initials = (profile.name || profile.email || 'C')
    .split(/\s+/)
    .slice(0, 2)
    .map(w => w[0]?.toUpperCase() || '')
    .join('')

  async function handleAvatarChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    setAvatarUploading(true)
    setAvatarMsg(null)
    try {
      const fd = new FormData()
      fd.append('avatar', file)
      const res = await fetch('/api/profile/avatar', { method: 'POST', body: fd })
      const data = (await res.json()) as { ok?: boolean; avatarUrl?: string; error?: string }
      if (!res.ok || !data.avatarUrl) {
        setAvatarMsg({ ok: false, text: data.error || 'Could not upload photo.' })
      } else {
        setAvatarUrl(data.avatarUrl)
        setAvatarMsg({ ok: true, text: 'Profile photo updated!' })
      }
    } catch {
      setAvatarMsg({ ok: false, text: 'Upload failed. Please try again.' })
    } finally {
      setAvatarUploading(false)
    }
  }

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

  function goTab(next: typeof tab, pushHistory = true) {
    setTab(next)
    setMenuOpen(false)
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior })
    }
    if (pushHistory && typeof window !== 'undefined') {
      const nextHash = `#${next}`
      if (window.location.hash !== nextHash) {
        window.history.pushState({ tab: next }, '', nextHash)
      }
    }
  }

  useEffect(() => {
    const validTabs = new Set([
      'projects',
      'invoices',
      'files',
      'contracts',
      'renewals',
      'timeline',
      'support',
      'profile',
    ])
    const syncFromHash = () => {
      const h = window.location.hash.replace(/^#/, '')
      if (validTabs.has(h)) {
        setTab(h as typeof tab)
      } else {
        setTab('projects')
      }
    }
    if (window.location.hash) {
      syncFromHash()
    } else {
      window.history.replaceState({ tab: 'projects' }, '', '#projects')
    }
    window.addEventListener('popstate', syncFromHash)
    return () => window.removeEventListener('popstate', syncFromHash)
  }, [])

  return (
    <div className="portal-drawer-shell client-protected" onContextMenu={e => e.preventDefault()}>
      {menuOpen && (
        <div
          className="drawer-backdrop"
          onClick={() => setMenuOpen(false)}
          aria-hidden="true"
        />
      )}

      <aside
        className={menuOpen ? 'portal-left-sidebar drawer open' : 'portal-left-sidebar drawer'}
        aria-label="Client Portal Menu"
      >
        <div className="sidebar-top-profile">
          <button type="button" className="sidebar-user-card top" onClick={() => goTab('profile')}>
            {avatarUrl ? (
              <img src={avatarUrl} alt={profile.name || 'Profile'} className="avatar-sm" />
            ) : (
              <span className="avatar-sm avatar-fallback">{initials}</span>
            )}
            <span className="sidebar-user-meta">
              <strong>{profile.name || 'Client'}</strong>
              <small className="muted">Edit profile</small>
            </span>
          </button>
          <button
            type="button"
            className="x"
            onClick={() => setMenuOpen(false)}
            aria-label="Close menu"
          >
            ✕
          </button>
        </div>

        <span className="portal-sidebar-title">Menu</span>
        <nav className="portal-side-nav ios-nav-group">
          <button type="button" className={tab === 'projects' ? 'nav-pill side-pill ios-nav-item active' : 'nav-pill side-pill ios-nav-item'} onClick={() => goTab('projects')}>
            <NavIcon name="projects" active={tab === 'projects'} />
            <span className="ios-nav-label">Projects ({projects.length})</span>
            {tab !== 'projects' && <span className="ios-chevron" aria-hidden="true">›</span>}
          </button>
          <button type="button" className={tab === 'invoices' ? 'nav-pill side-pill ios-nav-item active' : 'nav-pill side-pill ios-nav-item'} onClick={() => goTab('invoices')}>
            <NavIcon name="invoices" active={tab === 'invoices'} />
            <span className="ios-nav-label">Invoices ({invoices.length})</span>
            {tab !== 'invoices' && <span className="ios-chevron" aria-hidden="true">›</span>}
          </button>
          <button type="button" className={tab === 'files' ? 'nav-pill side-pill ios-nav-item active' : 'nav-pill side-pill ios-nav-item'} onClick={() => goTab('files')}>
            <NavIcon name="files" active={tab === 'files'} />
            <span className="ios-nav-label">Files ({files.length})</span>
            {tab !== 'files' && <span className="ios-chevron" aria-hidden="true">›</span>}
          </button>
          <button type="button" className={tab === 'contracts' ? 'nav-pill side-pill ios-nav-item active' : 'nav-pill side-pill ios-nav-item'} onClick={() => goTab('contracts')}>
            <NavIcon name="contracts" active={tab === 'contracts'} />
            <span className="ios-nav-label">Agreements ({contracts.length})</span>
            {tab !== 'contracts' && <span className="ios-chevron" aria-hidden="true">›</span>}
          </button>
          <button type="button" className={tab === 'renewals' ? 'nav-pill side-pill ios-nav-item active' : 'nav-pill side-pill ios-nav-item'} onClick={() => goTab('renewals')}>
            <NavIcon name="renewals" active={tab === 'renewals'} />
            <span className="ios-nav-label">Renewals ({renewals.length})</span>
            {tab !== 'renewals' && <span className="ios-chevron" aria-hidden="true">›</span>}
          </button>
          <button type="button" className={tab === 'timeline' ? 'nav-pill side-pill ios-nav-item active' : 'nav-pill side-pill ios-nav-item'} onClick={() => goTab('timeline')}>
            <NavIcon name="timeline" active={tab === 'timeline'} />
            <span className="ios-nav-label">Timeline</span>
            {tab !== 'timeline' && <span className="ios-chevron" aria-hidden="true">›</span>}
          </button>
          <button type="button" className={tab === 'support' ? 'nav-pill side-pill ios-nav-item active' : 'nav-pill side-pill ios-nav-item'} onClick={() => goTab('support')}>
            <NavIcon name="support" active={tab === 'support'} />
            <span className="ios-nav-label">Support</span>
            {tab !== 'support' && <span className="ios-chevron" aria-hidden="true">›</span>}
          </button>
          <button type="button" className={tab === 'profile' ? 'nav-pill side-pill ios-nav-item active' : 'nav-pill side-pill ios-nav-item'} onClick={() => goTab('profile')}>
            <NavIcon name="profile" active={tab === 'profile'} />
            <span className="ios-nav-label">Profile</span>
            {tab !== 'profile' && <span className="ios-chevron" aria-hidden="true">›</span>}
          </button>
        </nav>

        <div className="sidebar-bottom-brand">
          <BrandLogo size="sm" />
          {company && <span className="tag">{company}</span>}
        </div>
      </aside>

      <div className="portal-body full">
        <header className="top-header">
          <div className="row compact header-left">
            {tab !== 'projects' && (
              <button
                type="button"
                className="ghost sm back-btn"
                onClick={() => {
                  if (typeof window !== 'undefined' && window.history.length > 1) {
                    window.history.back()
                  } else {
                    goTab('projects')
                  }
                }}
                aria-label="Go back"
                title="Back"
              >
                ←
              </button>
            )}
            <button
              type="button"
              className="ghost sm menu-trigger"
              onClick={() => setMenuOpen(v => !v)}
              aria-label="Toggle menu"
            >
              <span aria-hidden="true">☰</span>
              <span className="menu-label"> Menu</span>
            </button>
            <button
              type="button"
              className="logo-trigger"
              onClick={() => setMenuOpen(v => !v)}
              aria-label="Open menu"
            >
              <BrandLogo size="sm" />
            </button>
            {company && <span className="tag hide-sm">{company}</span>}
          </div>
          <div className="row compact header-actions">
            <button
              type="button"
              className="header-avatar-btn"
              onClick={() => setMenuOpen(v => !v)}
              aria-label="Open profile menu"
            >
              {avatarUrl ? (
                <img src={avatarUrl} alt={profile.name || 'Profile'} className="avatar-sm" />
              ) : (
                <span className="avatar-sm avatar-fallback">{initials}</span>
              )}
            </button>
            <form action={logout} onSubmit={() => clearDashCache()}>
              <button className="ghost sm">Sign out</button>
            </form>
          </div>
        </header>

        {tab === 'projects' && (
          <>
            <div className="portal-hero">
              <TimeGreeting name={name} fallback="there" />
              <p className="muted">
                Track live progress, approve milestones, download deliverables, preview prototypes, and pay invoices securely.
              </p>
            </div>

            <ClientBannerSlider onNavigate={next => goTab(next)} />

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
          </>
        )}

        <div className="portal-main">
          {msState?.ok && <p className="ok-text">{msState.message}</p>}
          {cmtState?.ok && <p className="ok-text">{cmtState.message}</p>}
          {payNotice && <div className="alert">{payNotice}</div>}

      {tab === 'projects' && (
        <>
          {stats.outstanding > 0 && (
            <div className="banner" style={{ borderColor: '#fbbf24', background: '#fffbeb' }}>
              <div>
                <strong>Pending Payment: {formatINR(stats.outstanding)}</strong>
                <p className="muted">
                  You have {invoices.filter(i => i.status !== 'Paid').length} open invoice(s). View your branded bill or pay via UPI.
                </p>
              </div>
              <button type="button" className="btn sm" onClick={() => goTab('invoices')}>
                View &amp; Pay Invoices
              </button>
            </div>
          )}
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

          <div style={{ marginTop: '1.1rem' }}>
            <ClientOnboardingChecklist
              profileComplete={Boolean(profile.name && profile.phone && profile.company)}
              hasFiles={files.length > 0}
              hasSignedContract={contracts.some(c => c.status === 'Signed')}
              hasApprovedMilestone={milestones.some(m => m.status === 'approved' || m.status === 'completed')}
              onNavigate={setTab}
            />
          </div>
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
                          <a href={`/invoice/${inv.id}`} className="ghost sm">
                            View Bill
                          </a>
                          <a href={`/api/invoices/${inv.id}/pdf`} className="ghost sm">
                            Download PDF
                          </a>
                          {inv.status !== 'Paid' && balance > 0 && (
                            <>
                              <button
                                type="button"
                                className="btn sm"
                                onClick={() => handlePayNow(inv)}
                              >
                                {`Pay via UPI (${formatINR(balance)})`}
                              </button>
                              <button
                                type="button"
                                className="ghost sm"
                                onClick={() =>
                                  setProofInv({
                                    id: inv.id,
                                    invoice_number: inv.invoice_number,
                                    balance,
                                  })
                                }
                              >
                                I&apos;ve Paid
                              </button>
                            </>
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
          <ClientFileUploadBox projects={projects.map(p => ({ id: p.id, title: p.title }))} />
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

      {tab === 'contracts' && <ClientContractsTab contracts={contracts} />}

      {tab === 'support' && (
        <ClientTicketsSection
          tickets={tickets}
          projects={projects.map(p => ({ id: p.id, title: p.title }))}
        />
      )}

      {proofInv && <PaymentProofModal invoice={proofInv} onClose={() => setProofInv(null)} />}

      {tab === 'profile' && (
        <div className="card">
          <h2>Your profile &amp; photo</h2>
          <p className="muted">
            Keep your contact and billing details up to date so XyvorA can prepare accurate invoices and reach you quickly.
          </p>

          <div className="avatar-upload-row">
            {avatarUrl ? (
              <img src={avatarUrl} alt={profile.name || 'Profile photo'} className="avatar-lg" />
            ) : (
              <span className="avatar-lg avatar-fallback">{initials}</span>
            )}
            <div className="avatar-upload-controls">
              <label className="btn sm upload-btn">
                {avatarUploading ? 'Uploading...' : avatarUrl ? 'Change photo' : 'Upload photo'}
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  onChange={handleAvatarChange}
                  disabled={avatarUploading}
                  hidden
                />
              </label>
              <small className="muted">PNG, JPG, WebP, or GIF up to 2 MB.</small>
              {avatarMsg && (
                <small className={avatarMsg.ok ? 'ok-text' : 'err'}>{avatarMsg.text}</small>
              )}
            </div>
          </div>

          <div className="divider" />

          <form action={profAct} className="stack-form">
            <div className="grid two tight">
              <label>
                Full name *
                <input name="name" defaultValue={profile.name} required />
              </label>
              <label>
                Email (read-only)
                <input value={profile.email} disabled className="muted-input" />
              </label>
              <label>
                Company / Brand name
                <input name="company" defaultValue={profile.company} placeholder="Studio Name Pvt Ltd" />
              </label>
              <label>
                Phone / WhatsApp
                <input name="phone" defaultValue={profile.phone} placeholder="+91 98765 43210" />
              </label>
              <label>
                GST Number (optional)
                <input name="gst_number" defaultValue={profile.gstNumber} placeholder="29ABCDE1234F1Z5" />
              </label>
              <label>
                Website
                <input name="website" defaultValue={profile.website} placeholder="https://yourcompany.com" />
              </label>
              <label>
                Industry
                <input name="industry" defaultValue={profile.industry} placeholder="Retail / SaaS / Interior Design" />
              </label>
              <label>
                Billing address
                <input name="address" defaultValue={profile.address} placeholder="City, State, PIN" />
              </label>
            </div>
            {profState?.error && <p className="err">{profState.error}</p>}
            {profState?.ok && <p className="ok-text">{profState.message}</p>}
            <button className="btn" disabled={profPending}>
              {profPending ? 'Saving profile...' : 'Save profile'}
            </button>
          </form>
        </div>
      )}
        </div>
      </div>

      {/* App-like Mobile Bottom Navigation Bar */}
      <nav className="mobile-bottom-nav" aria-label="Quick navigation">
        <button
          type="button"
          className={tab === 'projects' ? 'mbn-item active' : 'mbn-item'}
          onClick={() => goTab('projects')}
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M3 7a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
          </svg>
          <span>Projects</span>
        </button>
        <button
          type="button"
          className={tab === 'invoices' ? 'mbn-item active' : 'mbn-item'}
          onClick={() => goTab('invoices')}
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
            <path d="M14 2v6h6M8 13h8M8 17h5" />
          </svg>
          <span>Invoices</span>
        </button>
        <button
          type="button"
          className={tab === 'files' ? 'mbn-item active' : 'mbn-item'}
          onClick={() => goTab('files')}
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
            <polyline points="7 10 12 15 17 10" />
            <line x1="12" y1="15" x2="12" y2="3" />
          </svg>
          <span>Files</span>
        </button>
        <button
          type="button"
          className={tab === 'support' ? 'mbn-item active' : 'mbn-item'}
          onClick={() => goTab('support')}
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z" />
          </svg>
          <span>Support</span>
        </button>
        <button
          type="button"
          className={menuOpen ? 'mbn-item active' : 'mbn-item'}
          onClick={() => setMenuOpen(v => !v)}
          aria-label="Open menu"
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M4 6h16M4 12h16M4 18h16" />
          </svg>
          <span>Menu</span>
        </button>
      </nav>
    </div>
  )
}
