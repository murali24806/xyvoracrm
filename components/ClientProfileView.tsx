'use client'
import Link from 'next/link'
import { useActionState, useState } from 'react'
import { sendClientInvite, updateClient, type ActionState } from '../app/actions'
import { addActivityNote, createReminder } from '../lib/actions/leads'
import { deleteProjectFile } from '../lib/actions/projects'
import { buildMailtoLink, buildWhatsAppLink, formatDate, formatDateTime, formatINR } from '../lib/format'
import InviteBanner from './InviteBanner'
import type { ExtendedClient } from './ClientsManager'

export default function ClientProfileView({
  client,
  projects,
  invoices,
  files,
  renewals,
  activities,
  isAdmin,
}: {
  client: ExtendedClient
  projects: { id: string; title: string; status: string; progress: number; service_type: string; deadline: string | null }[]
  invoices: { id: string; invoice_number: string; status: string; total: number; amount_paid: number; due_date: string }[]
  files: { id: string; file_name: string; category: string; size_bytes: number; created_at: string }[]
  renewals: { id: string; category: string; service_name: string; renewal_date: string; cost: number; status: string }[]
  activities: { id: string; activity_type: string; title: string; body: string | null; actor_name: string | null; created_at: string }[]
  isAdmin: boolean
}) {
  const [banner, setBanner] = useState<{ message?: string; inviteUrl?: string; emailed?: boolean } | null>(null)
  const [uploading, setUploading] = useState(false)
  const [uploadMsg, setUploadMsg] = useState<string | null>(null)

  const [editState, editAct, editPending] = useActionState<ActionState, FormData>(updateClient, null)
  const [actState, actAction, actPending] = useActionState<ActionState, FormData>(addActivityNote, null)
  const [remState, remAct, remPending] = useActionState<ActionState, FormData>(createReminder, null)
  const [, inviteAct] = useActionState<ActionState, FormData>(
    async (prev, fd) => {
      const res = await sendClientInvite(prev, fd)
      if (res?.ok) setBanner({ message: res.message, inviteUrl: res.inviteUrl, emailed: res.emailed })
      return res
    },
    null
  )

  const wa = buildWhatsAppLink(client.phone, `Hi ${client.name}, checking in from XyvorA!`)
  const mail = buildMailtoLink(client.email, `XyvorA Client Portal — ${client.company || client.name}`, '')

  async function handleUpload(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = e.currentTarget
    const fd = new FormData(form)
    setUploading(true)
    setUploadMsg(null)
    try {
      const res = await fetch('/api/files/upload', { method: 'POST', body: fd })
      const data = (await res.json()) as { ok?: boolean; error?: string }
      if (!res.ok) {
        setUploadMsg(data.error || 'Upload failed')
      } else {
        setUploadMsg('File uploaded. Refreshing...')
        form.reset()
        window.location.reload()
      }
    } catch {
      setUploadMsg('Upload failed')
    } finally {
      setUploading(false)
    }
  }

  return (
    <div>
      <div className="page-head">
        <div>
          <Link href="/admin/clients" className="muted">
            ← Back to Clients
          </Link>
          <h1>{client.name}</h1>
          <p className="muted">
            {client.company || 'Individual'} • {client.email}
            {client.phone ? ` • ${client.phone}` : ''}
          </p>
        </div>
        <div className="row compact wrap-row">
          {wa && (
            <a href={wa} target="_blank" rel="noreferrer" className="ghost sm">
              WhatsApp
            </a>
          )}
          {mail && (
            <a href={mail} className="ghost sm">
              Email
            </a>
          )}
          <form action={inviteAct}>
            <input type="hidden" name="id" value={client.id} />
            <input type="hidden" name="email" value={client.email} />
            <input type="hidden" name="name" value={client.name} />
            <button className="btn sm">Send magic invite link</button>
          </form>
        </div>
      </div>

      {banner && (
        <InviteBanner
          message={banner.message}
          inviteUrl={banner.inviteUrl}
          emailed={banner.emailed}
          onClose={() => setBanner(null)}
        />
      )}

      <div className="grid two">
        <div className="card">
          <h2>Client details</h2>
          <form action={editAct} className="stack-form">
            <input type="hidden" name="id" value={client.id} />
            <div className="grid two tight">
              <label>
                Name *
                <input name="name" defaultValue={client.name} required />
              </label>
              <label>
                Company
                <input name="company" defaultValue={client.company} />
              </label>
              <label>
                Phone
                <input name="phone" defaultValue={client.phone} />
              </label>
              <label>
                GST Number
                <input name="gst_number" defaultValue={client.gstNumber} />
              </label>
              <label>
                Website
                <input name="website" defaultValue={client.website} />
              </label>
              <label>
                Industry
                <input name="industry" defaultValue={client.industry} />
              </label>
              <label>
                Source
                <input name="source" defaultValue={client.source} />
              </label>
              <label>
                Tags
                <input name="tags" defaultValue={client.tags.join(', ')} />
              </label>
            </div>
            <label>
              Address
              <input name="address" defaultValue={client.address} />
            </label>
            <label>
              Internal note
              <textarea name="admin_note" rows={2} defaultValue={client.adminNote} />
            </label>
            {editState?.error && <p className="err">{editState.error}</p>}
            {editState?.ok && <p className="ok-text">{editState.message}</p>}
            <button className="btn sm" disabled={editPending}>
              {editPending ? 'Saving...' : 'Save profile'}
            </button>
          </form>
        </div>

        <div className="card">
          <h2>Activity timeline &amp; reminders</h2>
          <form action={actAction} className="stack-form">
            <input type="hidden" name="entity_type" value="client" />
            <input type="hidden" name="entity_id" value={client.id} />
            <input type="hidden" name="client_id" value={client.id} />
            <div className="row compact">
              <select name="activity_type" defaultValue="call">
                <option value="call">Call</option>
                <option value="meeting">Meeting</option>
                <option value="email">Email</option>
                <option value="note">Note</option>
              </select>
              <input name="title" placeholder="Log call, meeting, or note..." required />
              <button className="btn sm" disabled={actPending}>
                Log
              </button>
            </div>
            {actState?.ok && <small className="ok-text">{actState.message}</small>}
          </form>

          <form action={remAct} className="row compact">
            <input type="hidden" name="entity_type" value="client" />
            <input type="hidden" name="client_id" value={client.id} />
            <input name="title" placeholder="Follow-up reminder..." required />
            <input name="due_date" type="date" required />
            <button className="ghost sm" disabled={remPending}>
              + Reminder
            </button>
          </form>
          {remState?.ok && <small className="ok-text">{remState.message}</small>}

          <div className="divider" />
          <div className="timeline-list">
            {activities.map(a => (
              <div key={a.id} className="timeline-item">
                <div className="row">
                  <span className="tag">{a.activity_type}</span>
                  <small className="muted">{formatDateTime(a.created_at)}</small>
                </div>
                <strong>{a.title}</strong>
                {a.body && <p className="muted">{a.body}</p>}
                <small className="muted">By {a.actor_name || 'System'}</small>
              </div>
            ))}
            {activities.length === 0 && <p className="muted">No activity recorded yet.</p>}
          </div>
        </div>
      </div>

      <div className="grid two">
        <div className="card">
          <div className="row">
            <h2>Projects ({projects.length})</h2>
            <Link href="/admin/projects?new=1" className="ghost sm">
              + New project
            </Link>
          </div>
          <div className="stack-list">
            {projects.map(p => (
              <Link key={p.id} href={`/admin/projects/${p.id}`} className="attention-item">
                <div>
                  <strong>{p.title}</strong>
                  <small className="muted">
                    {p.service_type} • {p.progress}% • Due {formatDate(p.deadline)}
                  </small>
                </div>
                <span className="pill">{p.status}</span>
              </Link>
            ))}
            {projects.length === 0 && <p className="muted">No projects yet.</p>}
          </div>
        </div>

        <div className="card">
          <div className="row">
            <h2>Renewals ({renewals.length})</h2>
            <Link href="/admin/renewals" className="ghost sm">
              Manage
            </Link>
          </div>
          <div className="stack-list">
            {renewals.map(r => (
              <div key={r.id} className="attention-item">
                <div>
                  <strong>
                    {r.category}: {r.service_name}
                  </strong>
                  <small className="muted">
                    Renews {formatDate(r.renewal_date)} • {formatINR(r.cost)}
                  </small>
                </div>
                <span className="tag">{r.status}</span>
              </div>
            ))}
            {renewals.length === 0 && <p className="muted">No renewals tracked.</p>}
          </div>
        </div>
      </div>

      <div className="grid two">
        {isAdmin && (
          <div className="card">
            <div className="row">
              <h2>Invoices ({invoices.length})</h2>
              <Link href="/admin/invoices?new=1" className="ghost sm">
                + Create invoice
              </Link>
            </div>
            <div className="stack-list">
              {invoices.map(i => (
                <div key={i.id} className="attention-item">
                  <div>
                    <strong>{i.invoice_number}</strong>
                    <small className="muted">
                      Due {formatDate(i.due_date)} • Paid {formatINR(i.amount_paid)} / {formatINR(i.total)}
                    </small>
                  </div>
                  <div className="row compact">
                    <span className="pill">{i.status}</span>
                    <a href={`/api/invoices/${i.id}/pdf`} className="ghost xs">
                      PDF
                    </a>
                  </div>
                </div>
              ))}
              {invoices.length === 0 && <p className="muted">No invoices issued yet.</p>}
            </div>
          </div>
        )}

        <div className="card">
          <h2>Files &amp; deliverables ({files.length})</h2>
          <form onSubmit={handleUpload} className="row compact wrap-row">
            <input type="hidden" name="client_id" value={client.id} />
            <input type="file" name="file" required />
            <select name="category" defaultValue="deliverable">
              <option value="deliverable">Deliverable</option>
              <option value="contract">Contract</option>
              <option value="asset">Asset</option>
            </select>
            <button className="btn sm" disabled={uploading}>
              {uploading ? 'Uploading...' : 'Upload'}
            </button>
          </form>
          {uploadMsg && <small className="muted">{uploadMsg}</small>}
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
                  <button
                    type="button"
                    className="ghost xs danger-text"
                    onClick={async () => {
                      await deleteProjectFile(f.id)
                      window.location.reload()
                    }}
                  >
                    Delete
                  </button>
                </div>
              </div>
            ))}
            {files.length === 0 && <p className="muted">No files uploaded yet.</p>}
          </div>
        </div>
      </div>
    </div>
  )
}
