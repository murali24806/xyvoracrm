'use client'
import { useActionState, useCallback, useEffect, useMemo, useState } from 'react'
import {
  addClient,
  addProject,
  deleteClient,
  deleteProject,
  logout,
  resetPassword,
  resetPrototypeTimer,
  toggleClientAccess,
  updateClient,
  updateProject,
  type ActionState,
} from '../app/actions'
import BrandLogo from './BrandLogo'
import ViewButton from './ViewButton'

export type CRMClient = {
  id: string
  name: string
  email: string
  company: string
  phone: string
  adminNote: string
  lastSignInAt: string | null
  createdAt: string | null
  isBanned: boolean
}

export type CRMProject = {
  id: string
  client_id: string
  title: string
  status: string
  progress: number
  notes: string
  prototypeUrl: string
  timerEnabled: boolean
  timerMinutes: number
  timerStartedAt: string | null
  timerExpired: boolean
  timerRemainingMinutes: number | null
  created_at: string
}

const STATUSES = ['Active', 'In review', 'On hold', 'Completed'] as const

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

function formatDate(iso: string | null) {
  if (!iso) return 'Never'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '—'
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(d)
}

function generatePassword() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$'
  let out = ''
  for (let i = 0; i < 12; i++) {
    out += chars[Math.floor(Math.random() * chars.length)]
  }
  return out
}

function CredentialsBanner({
  creds,
  onClose,
}: {
  creds: { name: string; email: string; password: string }
  onClose: () => void
}) {
  const [copied, setCopied] = useState(false)
  const portalUrl = typeof window !== 'undefined' ? window.location.origin : ''

  async function copyDetails() {
    const text = `XyvorA Client Portal\nLogin URL: ${portalUrl}\nEmail: ${creds.email}\nPassword: ${creds.password}`
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      setTimeout(() => setCopied(false), 2500)
    } catch {}
  }

  return (
    <div className="banner cred-banner">
      <div className="banner-body">
        <strong>Client login ready for {creds.name}</strong>
        <p className="muted">
          Email: <code>{creds.email}</code> · Password: <code>{creds.password}</code>
        </p>
      </div>
      <div className="row compact">
        <button type="button" className="btn sm" onClick={copyDetails}>
          {copied ? 'Copied!' : 'Copy login details'}
        </button>
        <button type="button" className="ghost sm" onClick={onClose}>
          Dismiss
        </button>
      </div>
    </div>
  )
}

function ProjectRow({
  project,
  client,
  onFeedback,
}: {
  project: CRMProject
  client?: CRMClient
  onFeedback: (state: ActionState) => void
}) {
  const [saveState, saveAction, saving] = useActionState(updateProject, null)
  const [delState, delAction, deleting] = useActionState(deleteProject, null)
  const [resetTimerState, resetTimerAction, resettingTimer] = useActionState(resetPrototypeTimer, null)
  const [progress, setProgress] = useState(project.progress)
  const [showUrl, setShowUrl] = useState(false)
  const [timerOn, setTimerOn] = useState(project.timerEnabled)
  const [confirmDelete, setConfirmDelete] = useState(false)

  useEffect(() => setProgress(project.progress), [project.progress])
  useEffect(() => setTimerOn(project.timerEnabled), [project.timerEnabled])
  useEffect(() => {
    if (saveState) onFeedback(saveState)
  }, [saveState, onFeedback])
  useEffect(() => {
    if (delState) onFeedback(delState)
  }, [delState, onFeedback])
  useEffect(() => {
    if (resetTimerState) onFeedback(resetTimerState)
  }, [resetTimerState, onFeedback])

  return (
    <form action={saveAction} className="card crm-card">
      <input type="hidden" name="id" value={project.id} />
      <div className="crm-card-head">
        <div>
          <div className="row compact wrap-row">
            <span className={statusTone(project.status)}>{project.status}</span>
            <span className="muted">
              {client ? `${client.name}${client.company ? ` · ${client.company}` : ''}` : 'Unassigned'}
            </span>
            <span className="muted">· Added {formatDate(project.created_at)}</span>
          </div>
        </div>
        <div className="row compact">
          {project.prototypeUrl && (
            <ViewButton
              id={project.id}
              title={project.title}
              label="Preview"
              variant="ghost"
              isAdmin
              timerEnabled={project.timerEnabled}
              timerMinutes={project.timerMinutes}
            />
          )}
        </div>
      </div>

      <div className="grid two">
        <label>
          Project title
          <input name="title" defaultValue={project.title} required />
        </label>
        <div className="grid two tight">
          <label>
            Status
            <select name="status" defaultValue={project.status}>
              {STATUSES.map(st => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </label>
          <label>
            Progress ({progress}%)
            <input
              name="progress"
              type="number"
              min={0}
              max={100}
              value={progress}
              onChange={e => setProgress(Math.min(100, Math.max(0, Number(e.target.value) || 0)))}
            />
          </label>
        </div>
      </div>

      <div className="bar" role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100}>
        <i style={{ width: `${progress}%` }} />
      </div>

      <div className="grid two">
        <label>
          Client update note (visible to client)
          <textarea
            name="notes"
            rows={2}
            defaultValue={project.notes}
            placeholder="Share milestone updates, next steps, or review notes..."
          />
        </label>
        <label>
          Prototype link (hidden from client)
          <div className="input-group">
            <input
              name="url"
              type={showUrl ? 'text' : 'password'}
              defaultValue={project.prototypeUrl}
              placeholder="https://www.figma.com/... or https://preview..."
              autoComplete="off"
            />
            <button
              type="button"
              className="ghost sm"
              onClick={() => setShowUrl(v => !v)}
            >
              {showUrl ? 'Hide' : 'Show'}
            </button>
          </div>
        </label>
      </div>

      <div className="timer-box">
        <label className="toggle-row">
          <input
            type="checkbox"
            name="timer_enabled"
            checked={timerOn}
            onChange={e => setTimerOn(e.target.checked)}
          />
          <span>
            <strong>Timed prototype access</strong>
            <small className="muted">
              Optional: when enabled, the prototype only opens for the set minutes once the client opens it.
            </small>
          </span>
        </label>
        <div className="row compact wrap-row">
          <label className="inline-field">
            <span>Duration (min)</span>
            <input
              name="timer_minutes"
              type="number"
              min={1}
              max={1440}
              defaultValue={project.timerMinutes}
              readOnly={!timerOn}
              className={!timerOn ? 'muted-input' : undefined}
            />
          </label>
          {project.timerEnabled && (
            <span className={project.timerExpired ? 'tag danger-tag' : 'tag'}>
              {project.timerExpired
                ? 'Expired for client'
                : project.timerStartedAt
                  ? `Active (~${project.timerRemainingMinutes ?? 0}m left)`
                  : `Armed (${project.timerMinutes}m on first view)`}
            </span>
          )}
          {project.timerEnabled && project.timerStartedAt && (
            <button
              className="ghost sm"
              formAction={resetTimerAction}
              formNoValidate
              disabled={resettingTimer}
            >
              {resettingTimer ? 'Resetting…' : 'Reset timer'}
            </button>
          )}
        </div>
      </div>

      <div className="crm-card-foot">
        <div className="row compact">
          <button className="btn sm" disabled={saving}>
            {saving ? 'Saving…' : 'Save changes'}
          </button>
          {saveState?.ok && <span className="ok-text">Saved</span>}
          {saveState?.error && <span className="err">{saveState.error}</span>}
        </div>
        {!confirmDelete ? (
          <button
            type="button"
            className="ghost sm danger-text"
            onClick={() => setConfirmDelete(true)}
          >
            Delete project
          </button>
        ) : (
          <div className="row compact">
            <span className="muted">Confirm delete?</span>
            <button className="btn sm danger" formAction={delAction} disabled={deleting}>
              {deleting ? 'Deleting…' : 'Yes, delete'}
            </button>
            <button type="button" className="ghost sm" onClick={() => setConfirmDelete(false)}>
              Cancel
            </button>
          </div>
        )}
      </div>
    </form>
  )
}

function ClientCard({
  client,
  projectCount,
  onAddProjectForClient,
  onFeedback,
}: {
  client: CRMClient
  projectCount: number
  onAddProjectForClient: (clientId: string) => void
  onFeedback: (state: ActionState) => void
}) {
  const [editOpen, setEditOpen] = useState(false)
  const [resetOpen, setResetOpen] = useState(false)
  const [confirmDel, setConfirmDel] = useState(false)
  const [newPass, setNewPass] = useState('')

  const [updState, updAction, updating] = useActionState(updateClient, null)
  const [rstState, rstAction, resetting] = useActionState(resetPassword, null)
  const [togState, togAction, toggling] = useActionState(toggleClientAccess, null)
  const [delState, delAction, deleting] = useActionState(deleteClient, null)

  useEffect(() => {
    if (updState) {
      onFeedback(updState)
      if (updState.ok) setEditOpen(false)
    }
  }, [updState, onFeedback])
  useEffect(() => {
    if (rstState) {
      onFeedback(rstState)
      if (rstState.ok) {
        setResetOpen(false)
        setNewPass('')
      }
    }
  }, [rstState, onFeedback])
  useEffect(() => {
    if (togState) onFeedback(togState)
  }, [togState, onFeedback])
  useEffect(() => {
    if (delState) onFeedback(delState)
  }, [delState, onFeedback])

  return (
    <div className="card crm-card">
      <div className="crm-card-head">
        <div>
          <div className="row compact wrap-row">
            <h2>{client.name}</h2>
            {client.company && <span className="tag">{client.company}</span>}
            <span className={client.isBanned ? 'pill hold' : 'pill ok'}>
              {client.isBanned ? 'Paused' : 'Active access'}
            </span>
          </div>
          <p className="muted">
            {client.email}
            {client.phone ? ` · ${client.phone}` : ''} · {projectCount} project{projectCount === 1 ? '' : 's'} · Last login: {formatDate(client.lastSignInAt)}
          </p>
          {client.adminNote && <p className="crm-note">Internal note: {client.adminNote}</p>}
        </div>
        <div className="row compact wrap-row">
          <button type="button" className="btn sm" onClick={() => onAddProjectForClient(client.id)}>
            + Project
          </button>
          <button type="button" className="ghost sm" onClick={() => setEditOpen(v => !v)}>
            {editOpen ? 'Close edit' : 'Edit'}
          </button>
          <button type="button" className="ghost sm" onClick={() => setResetOpen(v => !v)}>
            Reset password
          </button>
          <form action={togAction}>
            <input type="hidden" name="id" value={client.id} />
            <input type="hidden" name="next_state" value={client.isBanned ? 'activate' : 'suspend'} />
            <button className="ghost sm" disabled={toggling}>
              {client.isBanned ? 'Restore access' : 'Pause access'}
            </button>
          </form>
          {!confirmDel ? (
            <button
              type="button"
              className="ghost sm danger-text"
              onClick={() => setConfirmDel(true)}
            >
              Delete
            </button>
          ) : (
            <form action={delAction} className="row compact">
              <input type="hidden" name="id" value={client.id} />
              <button className="btn sm danger" disabled={deleting}>
                {deleting ? 'Removing…' : 'Confirm delete'}
              </button>
              <button type="button" className="ghost sm" onClick={() => setConfirmDel(false)}>
                Cancel
              </button>
            </form>
          )}
        </div>
      </div>

      {editOpen && (
        <form action={updAction} className="subpanel">
          <input type="hidden" name="id" value={client.id} />
          <div className="grid two">
            <label>
              Client name
              <input name="name" defaultValue={client.name} required />
            </label>
            <label>
              Company / Brand
              <input name="company" defaultValue={client.company} placeholder="Optional" />
            </label>
            <label>
              Phone
              <input name="phone" defaultValue={client.phone} placeholder="Optional" />
            </label>
            <label>
              Private admin note (hidden from client)
              <input name="admin_note" defaultValue={client.adminNote} placeholder="Pricing, preferences, follow-up..." />
            </label>
          </div>
          <div className="row compact">
            <button className="btn sm" disabled={updating}>
              {updating ? 'Saving…' : 'Save client'}
            </button>
            {updState?.error && <span className="err">{updState.error}</span>}
          </div>
        </form>
      )}

      {resetOpen && (
        <form action={rstAction} className="subpanel">
          <input type="hidden" name="id" value={client.id} />
          <input type="hidden" name="name" value={client.name} />
          <input type="hidden" name="email" value={client.email} />
          <div className="row wrap-row">
            <div className="input-group grow">
              <input
                name="password"
                value={newPass}
                onChange={e => setNewPass(e.target.value)}
                placeholder="New password (min 8 characters)"
                minLength={8}
                required
              />
              <button
                type="button"
                className="ghost sm"
                onClick={() => setNewPass(generatePassword())}
              >
                Generate
              </button>
            </div>
            <button className="btn sm" disabled={resetting}>
              {resetting ? 'Updating…' : 'Update password'}
            </button>
          </div>
          {rstState?.error && <span className="err">{rstState.error}</span>}
        </form>
      )}
    </div>
  )
}

export default function AdminCRM({
  adminEmail,
  clients,
  projects,
}: {
  adminEmail: string
  clients: CRMClient[]
  projects: CRMProject[]
}) {
  const [tab, setTab] = useState<'projects' | 'clients'>('projects')
  const [showNewClient, setShowNewClient] = useState(false)
  const [showNewProject, setShowNewProject] = useState(false)
  const [preselectedClientId, setPreselectedClientId] = useState('')
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<string>('All')
  const [clientFilter, setClientFilter] = useState<string>('All')
  const [genPass, setGenPass] = useState('')
  const [newTimerOn, setNewTimerOn] = useState(false)
  const [toast, setToast] = useState<string | null>(null)
  const [lastCreds, setLastCreds] = useState<{ name: string; email: string; password: string } | null>(null)

  const [createClientState, createClientAction, creatingClient] = useActionState(addClient, null)
  const [createProjectState, createProjectAction, creatingProject] = useActionState(addProject, null)

  const handleFeedback = useCallback((state: ActionState) => {
    if (!state) return
    if (state.credentials) setLastCreds(state.credentials)
    if (state.message) setToast(state.message)
    else if (state.error) setToast(state.error)
  }, [])

  useEffect(() => {
    if (createClientState) {
      handleFeedback(createClientState)
      if (createClientState.ok) {
        setShowNewClient(false)
        setGenPass('')
      }
    }
  }, [createClientState, handleFeedback])

  useEffect(() => {
    if (createProjectState) {
      handleFeedback(createProjectState)
      if (createProjectState.ok) {
        setShowNewProject(false)
        setPreselectedClientId('')
        setNewTimerOn(false)
      }
    }
  }, [createProjectState, handleFeedback])

  const clientMap = useMemo(() => new Map(clients.map(c => [c.id, c])), [clients])

  const stats = useMemo(() => {
    const activeClients = clients.filter(c => !c.isBanned).length
    const activeProjects = projects.filter(p => p.status === 'Active' || p.status === 'In review')
    const completed = projects.filter(p => p.status === 'Completed').length
    const avgProgress = activeProjects.length
      ? Math.round(activeProjects.reduce((sum, p) => sum + p.progress, 0) / activeProjects.length)
      : 0
    return { activeClients, activeProjects: activeProjects.length, completed, avgProgress }
  }, [clients, projects])

  const filteredProjects = useMemo(() => {
    const q = search.trim().toLowerCase()
    return projects.filter(p => {
      if (statusFilter !== 'All' && p.status !== statusFilter) return false
      if (clientFilter !== 'All' && p.client_id !== clientFilter) return false
      if (!q) return true
      const c = clientMap.get(p.client_id)
      return (
        p.title.toLowerCase().includes(q) ||
        p.notes.toLowerCase().includes(q) ||
        (c?.name.toLowerCase().includes(q) ?? false) ||
        (c?.company.toLowerCase().includes(q) ?? false)
      )
    })
  }, [projects, statusFilter, clientFilter, search, clientMap])

  const filteredClients = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return clients
    return clients.filter(
      c =>
        c.name.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q) ||
        c.company.toLowerCase().includes(q)
    )
  }, [clients, search])

  return (
    <div className="wrap">
      <header className="top-header">
        <div className="row compact">
          <BrandLogo size="sm" />
          <span className="pill">Admin CRM</span>
        </div>
        <div className="row compact">
          <span className="muted hide-sm">{adminEmail}</span>
          <form action={logout}>
            <button className="ghost sm">Sign out</button>
          </form>
        </div>
      </header>

      <section className="kpi-grid">
        <div className="kpi">
          <span className="muted">Clients</span>
          <strong>{clients.length}</strong>
          <small className="muted">{stats.activeClients} active access</small>
        </div>
        <div className="kpi">
          <span className="muted">Active projects</span>
          <strong>{stats.activeProjects}</strong>
          <small className="muted">Active &amp; in review</small>
        </div>
        <div className="kpi">
          <span className="muted">Completed</span>
          <strong>{stats.completed}</strong>
          <small className="muted">{projects.length} total projects</small>
        </div>
        <div className="kpi">
          <span className="muted">Avg. active progress</span>
          <strong>{stats.avgProgress}%</strong>
          <small className="muted">Across active work</small>
        </div>
      </section>

      {lastCreds && <CredentialsBanner creds={lastCreds} onClose={() => setLastCreds(null)} />}

      {toast && (
        <div className="banner">
          <span>{toast}</span>
          <button type="button" className="ghost sm" onClick={() => setToast(null)}>
            Dismiss
          </button>
        </div>
      )}

      <div className="toolbar">
        <div className="tabs">
          <button
            type="button"
            className={tab === 'projects' ? 'tab active' : 'tab'}
            onClick={() => setTab('projects')}
          >
            Projects ({projects.length})
          </button>
          <button
            type="button"
            className={tab === 'clients' ? 'tab active' : 'tab'}
            onClick={() => setTab('clients')}
          >
            Clients ({clients.length})
          </button>
        </div>
        <div className="row compact wrap-row">
          <button
            type="button"
            className="ghost"
            onClick={() => {
              setShowNewClient(v => !v)
              setShowNewProject(false)
            }}
          >
            {showNewClient ? 'Close client form' : '+ New client'}
          </button>
          <button
            type="button"
            className="btn"
            onClick={() => {
              setShowNewProject(v => !v)
              setShowNewClient(false)
            }}
          >
            {showNewProject ? 'Close project form' : '+ New project'}
          </button>
        </div>
      </div>

      {showNewClient && (
        <form action={createClientAction} className="card create-panel">
          <h2>Add new client (invite-only credentials)</h2>
          <div className="grid two">
            <label>
              Client name
              <input name="name" placeholder="e.g. Aarav Sharma" required />
            </label>
            <label>
              Company / Brand
              <input name="company" placeholder="e.g. Studio North (optional)" />
            </label>
            <label>
              Login email
              <input name="email" type="email" placeholder="client@company.com" required />
            </label>
            <label>
              Phone / WhatsApp
              <input name="phone" placeholder="Optional" />
            </label>
            <label>
              Password (min 8 chars)
              <div className="input-group">
                <input
                  name="password"
                  value={genPass}
                  onChange={e => setGenPass(e.target.value)}
                  placeholder="Enter or generate password"
                  minLength={8}
                  required
                />
                <button
                  type="button"
                  className="ghost sm"
                  onClick={() => setGenPass(generatePassword())}
                >
                  Generate
                </button>
              </div>
            </label>
            <label>
              Internal CRM note (hidden from client)
              <input name="admin_note" placeholder="Lead source, retainer, preferences..." />
            </label>
          </div>
          {createClientState?.error && <p className="err">{createClientState.error}</p>}
          <div className="row compact">
            <button className="btn" disabled={creatingClient}>
              {creatingClient ? 'Creating…' : 'Create client account'}
            </button>
            <button type="button" className="ghost" onClick={() => setShowNewClient(false)}>
              Cancel
            </button>
          </div>
        </form>
      )}

      {showNewProject && (
        <form action={createProjectAction} className="card create-panel">
          <h2>Create project</h2>
          <div className="grid two">
            <label>
              Client
              <select
                name="client_id"
                value={preselectedClientId}
                onChange={e => setPreselectedClientId(e.target.value)}
                required
              >
                <option value="">Choose client</option>
                {clients.map(c => (
                  <option key={c.id} value={c.id}>
                    {c.name} {c.company ? `(${c.company})` : `(${c.email})`}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Project title
              <input name="title" placeholder="e.g. SaaS Marketing Website" required />
            </label>
            <label>
              Initial status
              <select name="status" defaultValue="Active">
                {STATUSES.map(st => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Initial progress (%)
              <input name="progress" type="number" min={0} max={100} defaultValue={10} />
            </label>
            <label>
              Update note for client
              <input name="notes" placeholder="Kickoff started, wireframes in progress..." />
            </label>
            <label>
              Prototype link (hidden from client)
              <input name="url" type="text" placeholder="https://www.figma.com/... (optional)" />
            </label>
          </div>
          <div className="timer-box">
            <label className="toggle-row">
              <input
                type="checkbox"
                name="timer_enabled"
                checked={newTimerOn}
                onChange={e => setNewTimerOn(e.target.checked)}
              />
              <span>
                <strong>Enable prototype preview timer (optional)</strong>
                <small className="muted">
                  Only allow the client to view the prototype for a set number of minutes.
                </small>
              </span>
            </label>
            <label className="inline-field">
              <span>Minutes</span>
              <input
                name="timer_minutes"
                type="number"
                min={1}
                max={1440}
                defaultValue={15}
                readOnly={!newTimerOn}
                className={!newTimerOn ? 'muted-input' : undefined}
              />
            </label>
          </div>
          {createProjectState?.error && <p className="err">{createProjectState.error}</p>}
          <div className="row compact">
            <button className="btn" disabled={creatingProject}>
              {creatingProject ? 'Creating…' : 'Create project'}
            </button>
            <button type="button" className="ghost" onClick={() => setShowNewProject(false)}>
              Cancel
            </button>
          </div>
        </form>
      )}

      <div className="filter-bar">
        <input
          className="search-input"
          type="search"
          value={search}
          onChange={e => setSearch(e.target.value)}
          placeholder={
            tab === 'projects'
              ? 'Search projects, notes, or clients…'
              : 'Search clients by name, email, or company…'
          }
        />
        {tab === 'projects' && (
          <>
            <select
              className="filter-select"
              value={clientFilter}
              onChange={e => setClientFilter(e.target.value)}
              aria-label="Filter by client"
            >
              <option value="All">All clients</option>
              {clients.map(c => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <div className="chips">
              {(['All', ...STATUSES] as const).map(st => (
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
          </>
        )}
      </div>

      {tab === 'projects' ? (
        filteredProjects.length ? (
          filteredProjects.map(p => (
            <ProjectRow
              key={p.id}
              project={p}
              client={clientMap.get(p.client_id)}
              onFeedback={handleFeedback}
            />
          ))
        ) : (
          <div className="card">
            <p className="muted">
              {projects.length === 0
                ? 'No projects yet. Click "+ New project" to assign your first project to a client.'
                : 'No projects match your current search or filters.'}
            </p>
          </div>
        )
      ) : filteredClients.length ? (
        filteredClients.map(c => (
          <ClientCard
            key={c.id}
            client={c}
            projectCount={projects.filter(p => p.client_id === c.id).length}
            onAddProjectForClient={id => {
              setPreselectedClientId(id)
              setShowNewProject(true)
              setShowNewClient(false)
            }}
            onFeedback={handleFeedback}
          />
        ))
      ) : (
        <div className="card">
          <p className="muted">
            {clients.length === 0
              ? 'No clients yet. Click "+ New client" to create login credentials for a client.'
              : 'No clients match your search.'}
          </p>
        </div>
      )}
    </div>
  )
}
