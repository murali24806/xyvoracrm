'use client'
import Link from 'next/link'
import { useActionState, useMemo, useState } from 'react'
import { addProject, type ActionState } from '../app/actions'
import { formatDate, formatINR } from '../lib/format'
import ViewButton from './ViewButton'

export type ProjectSummary = {
  id: string
  client_id: string
  clientName: string
  title: string
  status: string
  service_type: string
  start_date: string | null
  deadline: string | null
  budget: number
  amountPaid?: number
  amountInvoiced?: number
  progress: number
  notes: string
  hasPrototype: boolean
  timerEnabled: boolean
  timerMinutes: number
  timerExpired: boolean
}

const SERVICE_TYPES = ['website', 'branding', 'reels', 'SEO'] as const
const STATUSES = ['Active', 'In review', 'On hold', 'Completed'] as const

export default function ProjectsManager({
  projects,
  clients,
  staff,
  canCreate,
  showBudget,
  openNewByDefault = false,
}: {
  projects: ProjectSummary[]
  clients: { id: string; name: string; company: string }[]
  staff: { id: string; name: string; role: string }[]
  canCreate: boolean
  showBudget: boolean
  openNewByDefault?: boolean
}) {
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('All')
  const [showAdd, setShowAdd] = useState(openNewByDefault && canCreate)
  const [state, act, pending] = useActionState<ActionState, FormData>(
    async (prev, fd) => {
      const res = await addProject(prev, fd)
      if (res?.ok) setShowAdd(false)
      return res
    },
    null
  )

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return projects.filter(p => {
      if (statusFilter !== 'All' && p.status !== statusFilter) return false
      if (!q) return true
      return (
        p.title.toLowerCase().includes(q) ||
        p.clientName.toLowerCase().includes(q) ||
        p.service_type.toLowerCase().includes(q)
      )
    })
  }, [projects, search, statusFilter])

  return (
    <div>
      <div className="page-head">
        <div>
          <h1>Projects</h1>
          <p className="muted">{projects.length} visible project(s)</p>
        </div>
        {canCreate && (
          <button type="button" className="btn sm" onClick={() => setShowAdd(v => !v)}>
            {showAdd ? 'Close form' : '+ New project'}
          </button>
        )}
      </div>

      {showAdd && canCreate && (
        <form action={act} className="card">
          <h2>Create project</h2>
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
                    {c.company ? ` (${c.company})` : ''}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Project title *
              <input name="title" placeholder="Brand Identity & Next.js Website" required />
            </label>
            <label>
              Service type
              <select name="service_type" defaultValue="website">
                {SERVICE_TYPES.map(t => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Status
              <select name="status" defaultValue="Active">
                {STATUSES.map(st => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Start date
              <input name="start_date" type="date" />
            </label>
            <label>
              Deadline
              <input name="deadline" type="date" />
            </label>
            <label>
              Budget (₹)
              <input name="budget" type="number" min="0" step="500" defaultValue="0" />
            </label>
            <label>
              Initial progress %
              <input name="progress" type="number" min="0" max="100" defaultValue="0" />
            </label>
          </div>

          <label>
            Prototype link (optional, server-only)
            <input name="url" placeholder="https://www.figma.com/proto/..." />
          </label>
          <div className="timer-row">
            <label className="check-label">
              <input type="checkbox" name="timer_enabled" />
              <span>Enable timed preview</span>
            </label>
            <label className="inline-num">
              <span>Minutes</span>
              <input name="timer_minutes" type="number" min="1" max="1440" defaultValue="15" />
            </label>
          </div>

          {staff.length > 0 && (
            <div>
              <span className="note-label">Assign team members</span>
              <div className="row compact wrap-row">
                {staff.map(m => (
                  <label key={m.id} className="check-label tag">
                    <input type="checkbox" name="member_ids" value={m.id} />
                    <span>
                      {m.name} ({m.role})
                    </span>
                  </label>
                ))}
              </div>
            </div>
          )}

          <label>
            Notes for client
            <textarea name="notes" rows={2} placeholder="Deliverables & current focus..." />
          </label>
          {state?.error && <p className="err">{state.error}</p>}
          <button className="btn" disabled={pending}>
            {pending ? 'Creating...' : 'Create project'}
          </button>
        </form>
      )}

      <div className="filter-bar">
        <input
          type="search"
          className="grow"
          placeholder="Search projects by title, client, or service..."
          value={search}
          onChange={e => setSearch(e.target.value)}
        />
        <div className="chips">
          {['All', ...STATUSES].map(st => (
            <button
              key={st}
              type="button"
              className={statusFilter === st ? 'chip active' : 'chip'}
              onClick={() => setStatusFilter(st)}
            >
              {st}
            </button>
          ))}
        </div>
      </div>

      <div className="grid">
        {filtered.map(p => (
          <div key={p.id} className="card">
            <div className="row">
              <div>
                <Link href={`/admin/projects/${p.id}`} className="item-title-link">
                  <h2>{p.title}</h2>
                </Link>
                <small className="muted">
                  {p.clientName} • {p.service_type}
                </small>
              </div>
              <span className="pill">{p.status}</span>
            </div>

            <div className="bar">
              <i style={{ width: `${p.progress}%` }} />
            </div>

            <div className="row">
              <span className="muted">{p.progress}% complete</span>
              <span className="muted">Due {formatDate(p.deadline)}</span>
            </div>

            {showBudget && (
              <div className="note-box">
                <div className="row">
                  <span className="muted">Project Value</span>
                  <strong>{p.budget > 0 ? formatINR(p.budget) : 'Not set'}</strong>
                </div>
                <div className="row">
                  <small className="ok-text">Paid: {formatINR(p.amountPaid ?? 0)}</small>
                  <small className="muted">
                    Balance: {formatINR(Math.max(0, p.budget - (p.amountPaid ?? 0)))}
                  </small>
                </div>
              </div>
            )}

            <div className="row compact wrap-row">
              <Link href={`/admin/projects/${p.id}`} className="btn sm">
                Open workspace
              </Link>
              {p.hasPrototype && (
                <ViewButton
                  id={p.id}
                  title={p.title}
                  variant="ghost"
                  label="Preview prototype"
                  isAdmin
                  timerEnabled={p.timerEnabled}
                  timerMinutes={p.timerMinutes}
                  timerExpired={p.timerExpired}
                />
              )}
            </div>
          </div>
        ))}
        {filtered.length === 0 && (
          <div className="card">
            <p className="muted">No matching projects found.</p>
          </div>
        )}
      </div>
    </div>
  )
}
