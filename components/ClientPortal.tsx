'use client'
import { useMemo, useState } from 'react'
import { logout } from '../app/actions'
import { useCaptureGuard } from '../lib/useCaptureGuard'
import BrandLogo from './BrandLogo'
import ViewButton from './ViewButton'

export type ClientProject = {
  id: string
  title: string
  status: string
  progress: number
  notes: string
  hasPrototype: boolean
  timerEnabled: boolean
  timerMinutes: number
  timerExpiresAt: number | null
  timerExpired: boolean
  created_at: string
}

const FILTERS = ['All', 'Active', 'In review', 'On hold', 'Completed'] as const

function statusTone(status: string) {
  switch (status) {
    case 'Completed':
      return 'pill ok'
    case 'In review':
      return 'pill warn'
    case 'On hold':
      return 'pill hold'
    default:
      return 'pill'
  }
}

function formatDate(iso: string) {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(d)
}

export default function ClientPortal({
  name,
  email,
  company,
  projects,
}: {
  name?: string
  email?: string
  company?: string
  projects: ClientProject[]
}) {
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>('All')
  const watermarkText = email ? `${name ? `${name} · ` : ''}${email}` : name || 'XyvorA Confidential'
  useCaptureGuard(true)

  const stats = useMemo(() => {
    const active = projects.filter(p => p.status === 'Active' || p.status === 'In review')
    const completed = projects.filter(p => p.status === 'Completed').length
    const avg = active.length
      ? Math.round(active.reduce((sum, p) => sum + p.progress, 0) / active.length)
      : projects.length
        ? Math.round(projects.reduce((sum, p) => sum + p.progress, 0) / projects.length)
        : 0
    return { activeCount: active.length, completed, avg }
  }, [projects])

  const visible = useMemo(() => {
    if (filter === 'All') return projects
    return projects.filter(p => p.status === filter)
  }, [projects, filter])

  return (
    <div
      className="wrap client-protected"
      onContextMenu={e => e.preventDefault()}
    >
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
          Track live progress on your projects and preview prototypes securely inside your portal.
        </p>
      </div>

      <section className="kpi-grid three">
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
      </section>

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

      {!projects.length ? (
        <div className="card">
          <p className="muted">
            No projects assigned yet. Your projects and progress updates will appear here as soon as work begins.
          </p>
        </div>
      ) : !visible.length ? (
        <div className="card">
          <p className="muted">No projects with status &ldquo;{filter}&rdquo;.</p>
        </div>
      ) : (
        <div className="grid">
          {visible.map(p => (
            <section className="card client-card" key={p.id}>
              <div className="row">
                <h2>{p.title}</h2>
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
            </section>
          ))}
        </div>
      )}
    </div>
  )
}
