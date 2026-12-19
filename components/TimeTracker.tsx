'use client'
import { useActionState, useState } from 'react'
import { addTimeLog, deleteTimeLog, invoiceBillableHours } from '../lib/actions/tiers'
import type { ActionState } from '../app/actions'
import { formatDate, formatINR } from '../lib/format'

export default function TimeTracker({
  logs,
  projects,
  isAdmin,
}: {
  logs: {
    id: string
    project_id: string
    projectTitle: string
    userName: string
    log_date: string
    hours: number
    billable: boolean
    hourly_rate: number
    notes: string
    invoiced: boolean
  }[]
  projects: { id: string; title: string }[]
  isAdmin: boolean
}) {
  const [notice, setNotice] = useState<string | null>(null)
  const [state, act, pending] = useActionState<ActionState, FormData>(addTimeLog, null)

  const totalHours = logs.reduce((s, l) => s + l.hours, 0)
  const unbilledValue = logs
    .filter(l => l.billable && !l.invoiced)
    .reduce((s, l) => s + l.hours * l.hourly_rate, 0)

  const projectIdsWithUnbilled = Array.from(
    new Set(logs.filter(l => l.billable && !l.invoiced).map(l => l.project_id))
  )

  return (
    <div>
      <div className="page-head">
        <div>
          <h1>Time Logs &amp; Billable Hours</h1>
          <p className="muted">
            {totalHours.toFixed(1)} total hours logged
            {isAdmin ? ` • ${formatINR(unbilledValue)} unbilled` : ''}
          </p>
        </div>
      </div>

      {notice && <p className="ok-text">{notice}</p>}

      <form action={act} className="card">
        <h2>Log hours</h2>
        <div className="grid two tight">
          <label>
            Project *
            <select name="project_id" required defaultValue="">
              <option value="" disabled>Select project...</option>
              {projects.map(p => <option key={p.id} value={p.id}>{p.title}</option>)}
            </select>
          </label>
          <label>
            Date
            <input name="log_date" type="date" defaultValue={new Date().toISOString().slice(0, 10)} />
          </label>
          <label>
            Hours *
            <input name="hours" type="number" step="0.25" min="0.25" placeholder="2.5" required />
          </label>
          {isAdmin && (
            <label>
              Hourly Rate (₹)
              <input name="hourly_rate" type="number" step="50" min="0" defaultValue="1000" />
            </label>
          )}
        </div>
        <label>
          Work summary
          <input name="notes" placeholder="Built landing page hero & responsive grid" />
        </label>
        <div className="row">
          <label className="check-label">
            <input type="checkbox" name="billable" defaultChecked />
            <span>Billable to client</span>
          </label>
          <button className="btn sm" disabled={pending}>
            {pending ? 'Logging...' : '+ Log time'}
          </button>
        </div>
        {state?.error && <p className="err">{state.error}</p>}
        {state?.ok && <p className="ok-text">{state.message}</p>}
      </form>

      {isAdmin && projectIdsWithUnbilled.length > 0 && (
        <div className="card">
          <h3>Convert unbilled hours to invoice</h3>
          <div className="row compact wrap-row">
            {projectIdsWithUnbilled.map(pid => {
              const title = projects.find(p => p.id === pid)?.title || 'Project'
              return (
                <button
                  key={pid}
                  type="button"
                  className="ghost sm"
                  onClick={async () => {
                    const res = await invoiceBillableHours(pid)
                    setNotice(
                      res.ok
                        ? `Created invoice ${res.invoiceNumber} from unbilled hours.`
                        : res.error || 'Failed to invoice'
                    )
                    if (res.ok) window.location.reload()
                  }}
                >
                  Invoice {title}
                </button>
              )
            })}
          </div>
        </div>
      )}

      <div className="card table-card">
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Date</th>
                <th>Project</th>
                <th>Member</th>
                <th>Hours</th>
                {isAdmin && <th>Value</th>}
                <th>Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {logs.map(l => (
                <tr key={l.id}>
                  <td>{formatDate(l.log_date)}</td>
                  <td>
                    <strong>{l.projectTitle}</strong>
                    {l.notes && <div className="muted">{l.notes}</div>}
                  </td>
                  <td>{l.userName}</td>
                  <td>{l.hours}h</td>
                  {isAdmin && <td>{l.billable ? formatINR(l.hours * l.hourly_rate) : 'Non-billable'}</td>}
                  <td>
                    <span className={l.invoiced ? 'pill ok' : 'tag'}>
                      {l.invoiced ? 'Invoiced' : l.billable ? 'Unbilled' : 'Internal'}
                    </span>
                  </td>
                  <td>
                    {!l.invoiced && (
                      <button
                        type="button"
                        className="ghost xs danger-text"
                        onClick={async () => {
                          await deleteTimeLog(l.id)
                          window.location.reload()
                        }}
                      >
                        Delete
                      </button>
                    )}
                  </td>
                </tr>
              ))}
              {logs.length === 0 && (
                <tr><td colSpan={isAdmin ? 7 : 6} className="muted">No time logs recorded yet.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
