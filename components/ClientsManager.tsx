'use client'
import Link from 'next/link'
import { useActionState, useMemo, useState } from 'react'
import {
  addClient,
  deleteClient,
  sendClientInvite,
  toggleClientAccess,
  updateClient,
  type ActionState,
} from '../app/actions'
import { buildWhatsAppLink, formatDate } from '../lib/format'
import InviteBanner from './InviteBanner'

export type ExtendedClient = {
  id: string
  name: string
  email: string
  company: string
  phone: string
  gstNumber: string
  address: string
  website: string
  industry: string
  source: string
  tags: string[]
  adminNote: string
  projectCount: number
  lastSignInAt: string | null
  createdAt: string | null
  isBanned: boolean
}

export default function ClientsManager({
  clients,
  isAdmin,
  openNewByDefault = false,
}: {
  clients: ExtendedClient[]
  isAdmin: boolean
  openNewByDefault?: boolean
}) {
  const [search, setSearch] = useState('')
  const [showAdd, setShowAdd] = useState(openNewByDefault)
  const [editing, setEditing] = useState<ExtendedClient | null>(null)
  const [banner, setBanner] = useState<{ message?: string; inviteUrl?: string; emailed?: boolean } | null>(null)
  const [password, setPassword] = useState('')
  const [showPass, setShowPass] = useState(false)

  function generatePassword() {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789!@#$'
    let out = ''
    for (let i = 0; i < 12; i++) {
      out += chars[Math.floor(Math.random() * chars.length)]
    }
    setPassword(out)
    setShowPass(true)
  }

  const [addState, addAct, addPending] = useActionState<ActionState, FormData>(
    async (prev, fd) => {
      const res = await addClient(prev, fd)
      if (res?.ok) {
        setShowAdd(false)
        setPassword('')
        setBanner({ message: res.message, inviteUrl: res.inviteUrl, emailed: res.emailed })
      }
      return res
    },
    null
  )

  const [editState, editAct, editPending] = useActionState<ActionState, FormData>(updateClient, null)
  const [inviteState, inviteAct] = useActionState<ActionState, FormData>(
    async (prev, fd) => {
      const res = await sendClientInvite(prev, fd)
      if (res?.ok) {
        setBanner({ message: res.message, inviteUrl: res.inviteUrl, emailed: res.emailed })
      }
      return res
    },
    null
  )
  const [, toggleAct] = useActionState<ActionState, FormData>(toggleClientAccess, null)
  const [, delAct] = useActionState<ActionState, FormData>(deleteClient, null)

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return clients
    return clients.filter(
      c =>
        c.name.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q) ||
        c.company.toLowerCase().includes(q) ||
        c.industry.toLowerCase().includes(q) ||
        c.tags.some(t => t.toLowerCase().includes(q))
    )
  }, [clients, search])

  return (
    <div>
      <div className="page-head">
        <div>
          <h1>Clients</h1>
          <p className="muted">{clients.length} total client accounts</p>
        </div>
        <button type="button" className="btn sm" onClick={() => setShowAdd(v => !v)}>
          {showAdd ? 'Close form' : '+ Invite client'}
        </button>
      </div>

      {banner && (
        <InviteBanner
          message={banner.message}
          inviteUrl={banner.inviteUrl}
          emailed={banner.emailed}
          onClose={() => setBanner(null)}
        />
      )}
      {inviteState?.error && <p className="err">{inviteState.error}</p>}

      {showAdd && (
        <form action={addAct} className="card">
          <h2>Add new client &amp; login credentials</h2>
          <div className="grid two tight">
            <label>
              Full name *
              <input name="name" placeholder="Riya Sharma" required />
            </label>
            <label>
              Email (Login ID) *
              <input name="email" type="email" placeholder="riya@studio.in" required />
            </label>
            <label>
              Login password *
              <div className="input-group">
                <input
                  name="password"
                  type={showPass ? 'text' : 'password'}
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  placeholder="Min 6 characters"
                  minLength={6}
                  required
                />
                <button
                  type="button"
                  className="ghost sm"
                  onClick={() => setShowPass(v => !v)}
                >
                  {showPass ? 'Hide' : 'Show'}
                </button>
                <button
                  type="button"
                  className="ghost sm"
                  onClick={generatePassword}
                >
                  Generate
                </button>
              </div>
              <small className="muted">
                Sent to the client&apos;s email along with their one-click portal login link.
              </small>
            </label>
            <label>
              Company
              <input name="company" placeholder="Studio Riya Pvt Ltd" />
            </label>
            <label>
              Phone / WhatsApp
              <input name="phone" placeholder="+91 98765 43210" />
            </label>
            <label>
              GST Number
              <input name="gst_number" placeholder="29ABCDE1234F1Z5" />
            </label>
            <label>
              Website
              <input name="website" placeholder="https://studioriya.in" />
            </label>
            <label>
              Industry
              <input name="industry" placeholder="Fashion / SaaS / Retail" />
            </label>
            <label>
              Source
              <input name="source" placeholder="Instagram / Referral / Website" />
            </label>
            <label>
              Tags (comma separated)
              <input name="tags" placeholder="retainer, priority, branding" />
            </label>
            <label>
              Billing address
              <input name="address" placeholder="Bengaluru, Karnataka" />
            </label>
          </div>
          <label>
            Private internal note
            <textarea name="admin_note" rows={2} placeholder="Context, billing preferences..." />
          </label>
          {addState?.error && <p className="err">{addState.error}</p>}
          <button className="btn" disabled={addPending}>
            {addPending ? 'Creating & sending...' : 'Create client & send credentials'}
          </button>
        </form>
      )}

      <div className="filter-bar">
        <input
          type="search"
          className="grow"
          placeholder="Search clients by name, company, GST, industry, or tag..."
          value={search}
          onChange={e => setSearch(e.target.value)}
        />
      </div>

      <div className="stack">
        {filtered.map(c => {
          const wa = buildWhatsAppLink(c.phone, `Hi ${c.name}, checking in from XyvorA!`)
          return (
            <div key={c.id} className="item">
              <div className="item-head">
                <div>
                  <div className="row compact wrap-row">
                    <Link href={`/admin/clients/${c.id}`} className="item-title-link">
                      <strong>{c.name}</strong>
                    </Link>
                    {c.company && <span className="tag">{c.company}</span>}
                    {c.industry && <span className="tag">{c.industry}</span>}
                    <span className="pill">{c.projectCount} project(s)</span>
                    {c.isBanned && <span className="pill danger-pill">Paused</span>}
                  </div>
                  <p className="muted">
                    {c.email}
                    {c.phone ? ` • ${c.phone}` : ''}
                    {c.gstNumber ? ` • GST: ${c.gstNumber}` : ''}
                  </p>
                  <div className="row compact wrap-row">
                    <small className="muted">
                      Joined {formatDate(c.createdAt)} • Last sign-in {formatDate(c.lastSignInAt, 'Never')}
                    </small>
                    {c.tags.map(t => (
                      <span key={t} className="tag">
                        #{t}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="row compact wrap-row">
                  <Link href={`/admin/clients/${c.id}`} className="btn sm">
                    Open profile
                  </Link>
                  {wa && (
                    <a href={wa} target="_blank" rel="noreferrer" className="ghost sm">
                      WhatsApp
                    </a>
                  )}
                  <form action={inviteAct}>
                    <input type="hidden" name="id" value={c.id} />
                    <input type="hidden" name="email" value={c.email} />
                    <input type="hidden" name="name" value={c.name} />
                    <button className="ghost sm">Send magic link</button>
                  </form>
                  <button type="button" className="ghost sm" onClick={() => setEditing(c)}>
                    Edit
                  </button>
                  <form action={toggleAct}>
                    <input type="hidden" name="id" value={c.id} />
                    <input type="hidden" name="next_state" value={c.isBanned ? 'restore' : 'suspend'} />
                    <button className="ghost sm">{c.isBanned ? 'Restore' : 'Pause'}</button>
                  </form>
                  {isAdmin && (
                    <form
                      action={delAct}
                      onSubmit={e => {
                        if (!confirm(`Delete ${c.name} and all their projects?`)) e.preventDefault()
                      }}
                    >
                      <input type="hidden" name="id" value={c.id} />
                      <button className="ghost sm danger-text">Delete</button>
                    </form>
                  )}
                </div>
              </div>
            </div>
          )
        })}

        {filtered.length === 0 && (
          <div className="card">
            <p className="muted">No matching clients found.</p>
          </div>
        )}
      </div>

      {editing && (
        <div className="modal" onClick={() => setEditing(null)}>
          <form
            action={editAct}
            className="card modal-card"
            onClick={e => e.stopPropagation()}
          >
            <div className="row">
              <h2>Edit Client: {editing.name}</h2>
              <button type="button" className="x" onClick={() => setEditing(null)}>
                ✕
              </button>
            </div>
            <input type="hidden" name="id" value={editing.id} />
            <div className="grid two tight">
              <label>
                Full name *
                <input name="name" defaultValue={editing.name} required />
              </label>
              <label>
                Company
                <input name="company" defaultValue={editing.company} />
              </label>
              <label>
                Phone
                <input name="phone" defaultValue={editing.phone} />
              </label>
              <label>
                GST Number
                <input name="gst_number" defaultValue={editing.gstNumber} />
              </label>
              <label>
                Website
                <input name="website" defaultValue={editing.website} />
              </label>
              <label>
                Industry
                <input name="industry" defaultValue={editing.industry} />
              </label>
              <label>
                Source
                <input name="source" defaultValue={editing.source} />
              </label>
              <label>
                Tags (comma separated)
                <input name="tags" defaultValue={editing.tags.join(', ')} />
              </label>
            </div>
            <label>
              Address
              <input name="address" defaultValue={editing.address} />
            </label>
            <label>
              Private internal note
              <textarea name="admin_note" rows={2} defaultValue={editing.adminNote} />
            </label>
            {editState?.error && <p className="err">{editState.error}</p>}
            {editState?.ok && <p className="ok-text">{editState.message}</p>}
            <button className="btn" disabled={editPending}>
              {editPending ? 'Saving...' : 'Save changes'}
            </button>
          </form>
        </div>
      )}
    </div>
  )
}
