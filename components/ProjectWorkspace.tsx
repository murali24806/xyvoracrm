'use client'
import Link from 'next/link'
import { useActionState, useState } from 'react'
import {
  deleteProject,
  postProjectComment,
  resetPrototypeTimer,
  updateProject,
  type ActionState,
} from '../app/actions'
import {
  addMilestone,
  addTask,
  assignProjectMembers,
  deleteMilestone,
  deleteProjectFile,
  deleteTask,
  updateMilestoneStatus,
  updateTaskStatus,
} from '../lib/actions/projects'
import { formatDate, formatDateTime, formatINR } from '../lib/format'
import ViewButton from './ViewButton'
import ProjectFinancials, { type ProjectInvoiceRow } from './ProjectFinancials'

export type MilestoneRow = {
  id: string
  title: string
  description: string
  due_date: string
  amount: number
  status: string
  client_feedback: string
}

export type TaskRow = {
  id: string
  title: string
  priority: string
  status: string
  due_date: string
  assigneeName: string
}

export default function ProjectWorkspace({
  project,
  clientName,
  prototypeUrl,
  timerEnabled,
  timerMinutes,
  timerExpired,
  milestones,
  tasks,
  files,
  comments,
  staff,
  assignedMemberIds,
  canManageProject,
  isAdmin,
  clientEmail = '',
  clientPhone = '',
  agencyUpiId = '',
  projectInvoices = [],
}: {
  project: {
    id: string
    client_id: string
    title: string
    status: string
    service_type: string
    start_date: string
    deadline: string
    budget: number
    progress: number
    notes: string
  }
  clientName: string
  prototypeUrl: string
  timerEnabled: boolean
  timerMinutes: number
  timerExpired: boolean
  milestones: MilestoneRow[]
  tasks: TaskRow[]
  files: { id: string; file_name: string; category: string; size_bytes: number; created_at: string }[]
  comments: { id: string; author_name: string; author_role: string; body: string; is_internal: boolean; created_at: string }[]
  staff: { id: string; name: string; role: string }[]
  assignedMemberIds: string[]
  canManageProject: boolean
  isAdmin: boolean
  clientEmail?: string
  clientPhone?: string
  agencyUpiId?: string
  projectInvoices?: ProjectInvoiceRow[]
}) {
  const [uploading, setUploading] = useState(false)
  const [uploadErr, setUploadErr] = useState<string | null>(null)

  const [updState, updAct, updPending] = useActionState<ActionState, FormData>(updateProject, null)
  const [, resetTimerAct] = useActionState<ActionState, FormData>(resetPrototypeTimer, null)
  const [, delProjAct] = useActionState<ActionState, FormData>(deleteProject, null)
  const [msState, msAct, msPending] = useActionState<ActionState, FormData>(addMilestone, null)
  const [tkState, tkAct, tkPending] = useActionState<ActionState, FormData>(addTask, null)
  const [memState, memAct, memPending] = useActionState<ActionState, FormData>(assignProjectMembers, null)
  const [cmtState, cmtAct, cmtPending] = useActionState<ActionState, FormData>(postProjectComment, null)

  async function handleFileUpload(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = e.currentTarget
    const fd = new FormData(form)
    setUploading(true)
    setUploadErr(null)
    try {
      const res = await fetch('/api/files/upload', { method: 'POST', body: fd })
      const data = (await res.json()) as { ok?: boolean; error?: string }
      if (!res.ok) setUploadErr(data.error || 'Upload failed')
      else window.location.reload()
    } catch {
      setUploadErr('Upload failed')
    } finally {
      setUploading(false)
    }
  }

  return (
    <div>
      <div className="page-head">
        <div>
          <Link href="/admin/projects" className="muted">
            ← Back to Projects
          </Link>
          <h1>{project.title}</h1>
          <p className="muted">
            Client:{' '}
            {canManageProject ? (
              <Link href={`/admin/clients/${project.client_id}`}>{clientName}</Link>
            ) : (
              clientName
            )}{' '}
            • {project.service_type} • {project.progress}% complete
          </p>
        </div>
        <div className="row compact wrap-row">
          {prototypeUrl && (
            <ViewButton
              id={project.id}
              title={project.title}
              label="Preview prototype"
              isAdmin
              timerEnabled={timerEnabled}
              timerMinutes={timerMinutes}
              timerExpired={timerExpired}
            />
          )}
          {canManageProject && prototypeUrl && timerEnabled && (
            <form action={resetTimerAct}>
              <input type="hidden" name="id" value={project.id} />
              <button className="ghost sm">Reset preview timer</button>
            </form>
          )}
        </div>
      </div>

      {isAdmin && (
        <ProjectFinancials
          projectId={project.id}
          clientId={project.client_id}
          projectTitle={project.title}
          projectValue={project.budget}
          clientName={clientName}
          clientEmail={clientEmail}
          clientPhone={clientPhone}
          agencyUpiId={agencyUpiId}
          invoices={projectInvoices}
        />
      )}

      <div className="grid two">
        <div className="card">
          <h2>Milestones ({milestones.length})</h2>
          <p className="muted">
            Project progress ({project.progress}%) automatically updates as milestones are approved or completed.
          </p>
          <form action={msAct} className="stack-form">
            <input type="hidden" name="project_id" value={project.id} />
            <div className="grid two tight">
              <input name="title" placeholder="Milestone title (e.g. Wireframes)" required />
              <input name="due_date" type="date" />
              {isAdmin && <input name="amount" type="number" min="0" step="500" placeholder="Amount ₹" />}
              <select name="status" defaultValue="pending">
                <option value="pending">Pending</option>
                <option value="in_progress">In progress</option>
                <option value="submitted">Submitted for client review</option>
                <option value="completed">Completed</option>
              </select>
            </div>
            {msState?.error && <p className="err">{msState.error}</p>}
            <button className="btn sm" disabled={msPending}>
              {msPending ? 'Adding...' : '+ Add milestone'}
            </button>
          </form>

          <div className="stack-list">
            {milestones.map(m => (
              <div key={m.id} className="milestone-box">
                <div className="row">
                  <div>
                    <strong>{m.title}</strong>
                    <small className="muted">
                      Due {formatDate(m.due_date)}
                      {isAdmin && m.amount > 0 ? ` • ${formatINR(m.amount)}` : ''}
                    </small>
                  </div>
                  <div className="row compact">
                    <select
                      value={m.status}
                      onChange={async e => {
                        await updateMilestoneStatus(m.id, e.target.value)
                        window.location.reload()
                      }}
                    >
                      <option value="pending">Pending</option>
                      <option value="in_progress">In progress</option>
                      <option value="submitted">Submitted</option>
                      <option value="approved">Approved</option>
                      <option value="changes_requested">Changes requested</option>
                      <option value="completed">Completed</option>
                    </select>
                    {canManageProject && (
                      <button
                        type="button"
                        className="ghost xs danger-text"
                        onClick={async () => {
                          await deleteMilestone(m.id)
                          window.location.reload()
                        }}
                      >
                        ✕
                      </button>
                    )}
                  </div>
                </div>
                {m.client_feedback && (
                  <small className="err">Client feedback: {m.client_feedback}</small>
                )}
              </div>
            ))}
            {milestones.length === 0 && <p className="muted">No milestones yet.</p>}
          </div>
        </div>

        <div className="card">
          <h2>Tasks ({tasks.length})</h2>
          <form action={tkAct} className="stack-form">
            <input type="hidden" name="project_id" value={project.id} />
            <div className="grid two tight">
              <input name="title" placeholder="Task title..." required />
              <select name="assignee_id" defaultValue="">
                <option value="">Unassigned</option>
                {staff.map(s => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
              <select name="priority" defaultValue="medium">
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="urgent">Urgent</option>
              </select>
              <input name="due_date" type="date" />
            </div>
            {tkState?.error && <p className="err">{tkState.error}</p>}
            <button className="btn sm" disabled={tkPending}>
              {tkPending ? 'Adding...' : '+ Add task'}
            </button>
          </form>

          <div className="stack-list">
            {tasks.map(t => (
              <div key={t.id} className="attention-item">
                <div>
                  <strong className={t.status === 'done' ? 'strike' : ''}>{t.title}</strong>
                  <small className="muted">
                    {t.assigneeName || 'Unassigned'} • {t.priority} • Due {formatDate(t.due_date)}
                  </small>
                </div>
                <div className="row compact">
                  <select
                    value={t.status}
                    onChange={async e => {
                      await updateTaskStatus(t.id, e.target.value)
                      window.location.reload()
                    }}
                  >
                    <option value="todo">To do</option>
                    <option value="in_progress">In progress</option>
                    <option value="review">Review</option>
                    <option value="done">Done</option>
                  </select>
                  <button
                    type="button"
                    className="ghost xs danger-text"
                    onClick={async () => {
                      await deleteTask(t.id)
                      window.location.reload()
                    }}
                  >
                    ✕
                  </button>
                </div>
              </div>
            ))}
            {tasks.length === 0 && <p className="muted">No tasks yet.</p>}
          </div>
        </div>
      </div>

      <div className="grid two">
        <div className="card">
          <h2>Files &amp; deliverables ({files.length})</h2>
          <form onSubmit={handleFileUpload} className="row compact wrap-row">
            <input type="hidden" name="project_id" value={project.id} />
            <input type="hidden" name="client_id" value={project.client_id} />
            <input type="file" name="file" required />
            <select name="category" defaultValue="deliverable">
              <option value="deliverable">Deliverable</option>
              <option value="asset">Asset</option>
              <option value="contract">Contract</option>
            </select>
            <button className="btn sm" disabled={uploading}>
              {uploading ? 'Uploading...' : 'Upload'}
            </button>
          </form>
          {uploadErr && <p className="err">{uploadErr}</p>}

          <div className="stack-list">
            {files.map(f => (
              <div key={f.id} className="attention-item">
                <div>
                  <strong>{f.file_name}</strong>
                  <small className="muted">
                    {f.category} • {Math.max(1, Math.round((f.size_bytes || 0) / 1024))} KB
                  </small>
                </div>
                <div className="row compact">
                  <a href={`/api/files/${f.id}/download`} className="ghost xs">
                    Download
                  </a>
                  {canManageProject && (
                    <button
                      type="button"
                      className="ghost xs danger-text"
                      onClick={async () => {
                        await deleteProjectFile(f.id)
                        window.location.reload()
                      }}
                    >
                      ✕
                    </button>
                  )}
                </div>
              </div>
            ))}
            {files.length === 0 && <p className="muted">No files uploaded yet.</p>}
          </div>
        </div>

        <div className="card">
          <h2>Comment thread ({comments.length})</h2>
          <form action={cmtAct} className="stack-form">
            <input type="hidden" name="project_id" value={project.id} />
            <textarea name="body" rows={2} placeholder="Write an update or question..." required />
            <div className="row">
              <label className="check-label">
                <input type="checkbox" name="is_internal" />
                <span>Internal team note (hidden from client)</span>
              </label>
              <button className="btn sm" disabled={cmtPending}>
                {cmtPending ? 'Posting...' : 'Post comment'}
              </button>
            </div>
            {cmtState?.error && <p className="err">{cmtState.error}</p>}
          </form>

          <div className="timeline-list">
            {comments.map(c => (
              <div key={c.id} className={c.is_internal ? 'timeline-item internal-note' : 'timeline-item'}>
                <div className="row">
                  <div className="row compact">
                    <strong>{c.author_name}</strong>
                    <span className="tag">{c.author_role}</span>
                    {c.is_internal && <span className="pill warn">Internal</span>}
                  </div>
                  <small className="muted">{formatDateTime(c.created_at)}</small>
                </div>
                <p>{c.body}</p>
              </div>
            ))}
            {comments.length === 0 && <p className="muted">No comments yet.</p>}
          </div>
        </div>
      </div>

      {canManageProject && (
        <div className="grid two">
          <form action={updAct} className="card">
            <h2>Project settings &amp; prototype</h2>
            <input type="hidden" name="id" value={project.id} />
            <div className="grid two tight">
              <label>
                Title *
                <input name="title" defaultValue={project.title} required />
              </label>
              <label>
                Service type
                <select name="service_type" defaultValue={project.service_type}>
                  <option value="website">website</option>
                  <option value="branding">branding</option>
                  <option value="reels">reels</option>
                  <option value="SEO">SEO</option>
                </select>
              </label>
              <label>
                Status
                <select name="status" defaultValue={project.status}>
                  <option value="Active">Active</option>
                  <option value="In review">In review</option>
                  <option value="On hold">On hold</option>
                  <option value="Completed">Completed</option>
                </select>
              </label>
              <label>
                Progress %
                <input name="progress" type="number" min="0" max="100" defaultValue={project.progress} />
              </label>
              <label>
                Start date
                <input name="start_date" type="date" defaultValue={project.start_date} />
              </label>
              <label>
                Deadline
                <input name="deadline" type="date" defaultValue={project.deadline} />
              </label>
              {isAdmin && (
                <label>
                  Budget (₹)
                  <input name="budget" type="number" defaultValue={project.budget} />
                </label>
              )}
            </div>
            <label>
              Prototype URL
              <input name="url" defaultValue={prototypeUrl} placeholder="https://..." />
            </label>
            <div className="timer-row">
              <label className="check-label">
                <input type="checkbox" name="timer_enabled" defaultChecked={timerEnabled} />
                <span>Timed preview</span>
              </label>
              <label className="inline-num">
                <span>Minutes</span>
                <input name="timer_minutes" type="number" min="1" max="1440" defaultValue={timerMinutes} />
              </label>
            </div>
            <label>
              Client update notes
              <textarea name="notes" rows={2} defaultValue={project.notes} />
            </label>
            {updState?.error && <p className="err">{updState.error}</p>}
            {updState?.ok && <p className="ok-text">{updState.message}</p>}
            <div className="row">
              <button className="btn sm" disabled={updPending}>
                {updPending ? 'Saving...' : 'Save project'}
              </button>
              <button
                type="submit"
                formAction={delProjAct}
                className="ghost sm danger-text"
                onClick={e => {
                  if (!confirm(`Delete "${project.title}"?`)) e.preventDefault()
                }}
              >
                Delete project
              </button>
            </div>
          </form>

          <form action={memAct} className="card">
            <h2>Assigned team members</h2>
            <p className="muted">
              Staff with the Designer/Developer role only see projects where they are assigned here.
            </p>
            <input type="hidden" name="project_id" value={project.id} />
            <div className="stack-list">
              {staff.map(m => (
                <label key={m.id} className="check-label">
                  <input
                    type="checkbox"
                    name="member_ids"
                    value={m.id}
                    defaultChecked={assignedMemberIds.includes(m.id)}
                  />
                  <span>
                    {m.name} ({m.role})
                  </span>
                </label>
              ))}
              {staff.length === 0 && <p className="muted">No staff members found.</p>}
            </div>
            {memState?.ok && <p className="ok-text">{memState.message}</p>}
            <button className="btn sm" disabled={memPending}>
              {memPending ? 'Saving...' : 'Save team'}
            </button>
          </form>
        </div>
      )}
    </div>
  )
}
