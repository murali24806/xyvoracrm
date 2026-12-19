'use client'
import { useActionState, useState } from 'react'
import { replyToTicket, updateTicketStatus } from '../lib/actions/tiers'
import type { ActionState } from '../app/actions'
import { formatDateTime } from '../lib/format'

export type TicketItem = {
  id: string
  ticket_number: string
  clientName: string
  subject: string
  message: string
  status: string
  priority: string
  assignee_id: string | null
  created_at: string
  replies: { id: string; author_name: string; author_role: string; body: string; created_at: string }[]
}

export default function TicketsManager({
  tickets,
  staff,
}: {
  tickets: TicketItem[]
  staff: { id: string; name: string }[]
}) {
  const [selectedId, setSelectedId] = useState<string | null>(tickets[0]?.id ?? null)
  const [replyState, replyAct, replyPending] = useActionState<ActionState, FormData>(replyToTicket, null)
  const selected = tickets.find(t => t.id === selectedId) ?? tickets[0] ?? null

  return (
    <div>
      <div className="page-head">
        <div>
          <h1>Support Tickets</h1>
          <p className="muted">Client support queue with priority, status tracking, assignees &amp; reply threads.</p>
        </div>
      </div>

      {tickets.length === 0 ? (
        <div className="card">
          <p className="muted">No support tickets yet.</p>
        </div>
      ) : (
        <div className="grid two">
          <div className="card">
            <h2>Queue ({tickets.length})</h2>
            <div className="stack-list">
              {tickets.map(t => (
                <button
                  key={t.id}
                  type="button"
                  className={selected?.id === t.id ? 'attention-item active-ticket' : 'attention-item'}
                  onClick={() => setSelectedId(t.id)}
                >
                  <div style={{ textAlign: 'left' }}>
                    <strong>{t.ticket_number}: {t.subject}</strong>
                    <small className="muted">{t.clientName} • {formatDateTime(t.created_at)}</small>
                  </div>
                  <div className="row compact">
                    <span className="tag">{t.priority}</span>
                    <span className="pill">{t.status}</span>
                  </div>
                </button>
              ))}
            </div>
          </div>

          {selected && (
            <div className="card">
              <div className="row">
                <div>
                  <h2>{selected.ticket_number} — {selected.subject}</h2>
                  <small className="muted">From {selected.clientName}</small>
                </div>
              </div>

              <div className="row compact wrap-row">
                <select
                  value={selected.status}
                  onChange={async e => {
                    await updateTicketStatus(selected.id, e.target.value, selected.assignee_id ?? '')
                    window.location.reload()
                  }}
                >
                  <option value="Open">Open</option>
                  <option value="In Progress">In Progress</option>
                  <option value="Waiting on Client">Waiting on Client</option>
                  <option value="Resolved">Resolved</option>
                </select>
                <select
                  value={selected.assignee_id ?? ''}
                  onChange={async e => {
                    await updateTicketStatus(selected.id, selected.status, e.target.value)
                    window.location.reload()
                  }}
                >
                  <option value="">Unassigned</option>
                  {staff.map(s => (
                    <option key={s.id} value={s.id}>{s.name}</option>
                  ))}
                </select>
              </div>

              <div className="note-box">
                <span className="note-label">Client message</span>
                <p>{selected.message}</p>
              </div>

              <div className="timeline-list">
                {selected.replies.map(r => (
                  <div key={r.id} className="timeline-item">
                    <div className="row">
                      <strong>{r.author_name} <span className="tag">{r.author_role}</span></strong>
                      <small className="muted">{formatDateTime(r.created_at)}</small>
                    </div>
                    <p>{r.body}</p>
                  </div>
                ))}
              </div>

              <form action={replyAct} className="stack-form">
                <input type="hidden" name="ticket_id" value={selected.id} />
                <textarea name="body" rows={2} placeholder="Write a reply to the client..." required />
                {replyState?.ok && <small className="ok-text">{replyState.message}</small>}
                <button className="btn sm" disabled={replyPending}>
                  {replyPending ? 'Sending...' : 'Send reply'}
                </button>
              </form>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
