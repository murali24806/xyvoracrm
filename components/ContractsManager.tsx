'use client'
import { useActionState, useState } from 'react'
import { createContract, deleteContract, sendContract } from '../lib/actions/tiers'
import type { ActionState } from '../app/actions'
import { formatDate, formatDateTime } from '../lib/format'

const TEMPLATES: Record<string, { title: string; body: string }> = {
  sow: {
    title: 'Website Design & Development Agreement',
    body: `1. SCOPE OF WORK\nXyvorA will design, develop, and deliver the website as outlined in the approved proposal.\n\n2. PAYMENT TERMS\n50% advance prior to kickoff; 50% upon final staging approval before launch.\n\n3. REVISIONS\nIncludes up to 2 structured revision rounds per milestone.\n\n4. OWNERSHIP\nUpon full payment, final source files and deployment ownership transfer to the Client.`,
  },
  nda: {
    title: 'Mutual Non-Disclosure Agreement (NDA)',
    body: `Both parties agree to keep all business strategies, source code, designs, credentials, pricing, and client data strictly confidential during and after the engagement.`,
  },
  retainer: {
    title: 'Monthly Maintenance & Growth Retainer',
    body: `XyvorA will provide ongoing support, security updates, performance monitoring, and agreed monthly deliverables. Either party may cancel with 15 days written notice.`,
  },
}

export default function ContractsManager({
  contracts,
  clients,
  projects,
}: {
  contracts: {
    id: string
    contract_number: string
    clientName: string
    title: string
    status: string
    start_date: string
    end_date: string
    signed_name: string
    signed_at: string
  }[]
  clients: { id: string; name: string }[]
  projects: { id: string; title: string }[]
}) {
  const [showNew, setShowNew] = useState(false)
  const [title, setTitle] = useState(TEMPLATES.sow.title)
  const [body, setBody] = useState(TEMPLATES.sow.body)
  const [state, act, pending] = useActionState<ActionState, FormData>(
    async (prev, fd) => {
      const res = await createContract(prev, fd)
      if (res?.ok) setShowNew(false)
      return res
    },
    null
  )

  return (
    <div>
      <div className="page-head">
        <div>
          <h1>Contracts &amp; Agreements</h1>
          <p className="muted">Send SOWs, NDAs &amp; retainer agreements for digital client e-signature.</p>
        </div>
        <button type="button" className="btn sm" onClick={() => setShowNew(v => !v)}>
          {showNew ? 'Close form' : '+ New contract'}
        </button>
      </div>

      {state?.ok && <p className="ok-text">{state.message}</p>}

      {showNew && (
        <form action={act} className="card">
          <div className="row wrap-row">
            <h2>Draft agreement</h2>
            <div className="chips">
              {Object.entries(TEMPLATES).map(([k, tpl]) => (
                <button
                  key={k}
                  type="button"
                  className="chip"
                  onClick={() => {
                    setTitle(tpl.title)
                    setBody(tpl.body)
                  }}
                >
                  Use {k.toUpperCase()}
                </button>
              ))}
            </div>
          </div>

          <div className="grid two tight">
            <label>
              Client *
              <select name="client_id" required defaultValue="">
                <option value="" disabled>Select client...</option>
                {clients.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </label>
            <label>
              Project (optional)
              <select name="project_id" defaultValue="">
                <option value="">None</option>
                {projects.map(p => <option key={p.id} value={p.id}>{p.title}</option>)}
              </select>
            </label>
            <label>
              Title *
              <input name="title" value={title} onChange={e => setTitle(e.target.value)} required />
            </label>
            <label>
              Status
              <select name="status" defaultValue="Sent">
                <option value="Sent">Send immediately for signature</option>
                <option value="Draft">Save as draft</option>
              </select>
            </label>
            <label>
              Start date
              <input name="start_date" type="date" />
            </label>
            <label>
              End date
              <input name="end_date" type="date" />
            </label>
          </div>
          <label>
            Contract terms *
            <textarea name="body" rows={7} value={body} onChange={e => setBody(e.target.value)} required />
          </label>
          {state?.error && <p className="err">{state.error}</p>}
          <button className="btn" disabled={pending}>
            {pending ? 'Saving...' : 'Create contract'}
          </button>
        </form>
      )}

      <div className="card table-card">
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Contract #</th>
                <th>Title</th>
                <th>Client</th>
                <th>Dates</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {contracts.map(c => (
                <tr key={c.id}>
                  <td><strong>{c.contract_number}</strong></td>
                  <td>{c.title}</td>
                  <td>{c.clientName}</td>
                  <td>{formatDate(c.start_date)} → {formatDate(c.end_date)}</td>
                  <td>
                    <span className={c.status === 'Signed' ? 'pill ok' : 'pill'}>{c.status}</span>
                    {c.signed_name && (
                      <div className="muted">
                        Signed by {c.signed_name} ({formatDateTime(c.signed_at)})
                      </div>
                    )}
                  </td>
                  <td>
                    <div className="row compact">
                      {c.status === 'Draft' && (
                        <button
                          type="button"
                          className="btn xs"
                          onClick={async () => {
                            await sendContract(c.id)
                            window.location.reload()
                          }}
                        >
                          Send
                        </button>
                      )}
                      <button
                        type="button"
                        className="ghost xs danger-text"
                        onClick={async () => {
                          await deleteContract(c.id)
                          window.location.reload()
                        }}
                      >
                        Delete
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {contracts.length === 0 && (
                <tr><td colSpan={6} className="muted">No contracts created yet.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
