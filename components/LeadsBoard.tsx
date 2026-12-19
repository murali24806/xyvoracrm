'use client'
import Link from 'next/link'
import { useActionState, useMemo, useState } from 'react'
import {
  addActivityNote,
  convertLeadToClient,
  createLead,
  deleteLead,
  moveLeadStage,
  updateLead,
} from '../lib/actions/leads'
import type { ActionState } from '../app/actions'
import { buildMailtoLink, buildWhatsAppLink, formatDate, formatINR } from '../lib/format'
import InviteBanner from './InviteBanner'

export type LeadStage = {
  slug: string
  label: string
  position: number
  color: string
}

export type LeadRecord = {
  id: string
  name: string
  company: string
  phone: string
  email: string
  source: string
  service_interested: string
  budget: number
  expected_value: number
  stage: string
  next_follow_up: string
  lost_reason: string
  notes: string
  converted_client_id: string | null
  converted_project_id: string | null
  created_at: string
}

const SOURCES = ['Instagram', 'referral', 'website', 'WhatsApp', 'other'] as const
const SERVICES = ['website', 'branding', 'reels', 'SEO', 'full_stack', 'other'] as const

export default function LeadsBoard({
  initialLeads,
  stages,
  openNewByDefault = false,
}: {
  initialLeads: LeadRecord[]
  stages: LeadStage[]
  openNewByDefault?: boolean
}) {
  const [leads, setLeads] = useState<LeadRecord[]>(initialLeads)
  const [view, setView] = useState<'kanban' | 'list'>('kanban')
  const [search, setSearch] = useState('')
  const [sourceFilter, setSourceFilter] = useState('All')
  const [showCreate, setShowCreate] = useState(openNewByDefault)
  const [editing, setEditing] = useState<LeadRecord | null>(null)
  const [converting, setConverting] = useState<LeadRecord | null>(null)
  const [loggingLead, setLoggingLead] = useState<LeadRecord | null>(null)
  const [dragId, setDragId] = useState<string | null>(null)
  const [banner, setBanner] = useState<{ message?: string; inviteUrl?: string; emailed?: boolean } | null>(null)

  const [createState, createAct, createPending] = useActionState<ActionState, FormData>(createLead, null)
  const [editState, editAct, editPending] = useActionState<ActionState, FormData>(updateLead, null)
  const [convState, convAct, convPending] = useActionState<ActionState, FormData>(
    async (prev, fd) => {
      const res = await convertLeadToClient(prev, fd)
      if (res?.ok) {
        setConverting(null)
        setBanner({ message: res.message, inviteUrl: res.inviteUrl, emailed: res.emailed })
      }
      return res
    },
    null
  )
  const [logState, logAct, logPending] = useActionState<ActionState, FormData>(addActivityNote, null)
  const [, delAct] = useActionState<ActionState, FormData>(deleteLead, null)

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return leads.filter(l => {
      if (sourceFilter !== 'All' && l.source.toLowerCase() !== sourceFilter.toLowerCase()) return false
      if (!q) return true
      return (
        l.name.toLowerCase().includes(q) ||
        l.company.toLowerCase().includes(q) ||
        l.email.toLowerCase().includes(q) ||
        l.phone.toLowerCase().includes(q) ||
        l.service_interested.toLowerCase().includes(q)
      )
    })
  }, [leads, search, sourceFilter])

  async function handleDrop(stageSlug: string) {
    if (!dragId) return
    const target = leads.find(l => l.id === dragId)
    setDragId(null)
    if (!target || target.stage === stageSlug) return

    let lostReason = ''
    if (stageSlug === 'lost') {
      lostReason = window.prompt('Optional lost reason (e.g. Budget, Timeline, Competitor):') ?? ''
    }

    setLeads(prev =>
      prev.map(l => (l.id === target.id ? { ...l, stage: stageSlug, lost_reason: lostReason } : l))
    )
    await moveLeadStage(target.id, stageSlug, lostReason)
  }

  async function handleStageSelect(leadId: string, stageSlug: string) {
    let lostReason = ''
    if (stageSlug === 'lost') {
      lostReason = window.prompt('Optional lost reason:') ?? ''
    }
    setLeads(prev =>
      prev.map(l => (l.id === leadId ? { ...l, stage: stageSlug, lost_reason: lostReason } : l))
    )
    await moveLeadStage(leadId, stageSlug, lostReason)
  }

  const pipelineTotal = filtered
    .filter(l => l.stage !== 'won' && l.stage !== 'lost')
    .reduce((s, l) => s + l.expected_value, 0)

  return (
    <div>
      <div className="page-head">
        <div>
          <h1>Leads &amp; Pipeline</h1>
          <p className="muted">
            {filtered.length} lead(s) • Open pipeline value {formatINR(pipelineTotal)}
          </p>
        </div>
        <div className="row compact wrap-row">
          <div className="view-switch">
            <button
              type="button"
              className={view === 'kanban' ? 'switch-btn active' : 'switch-btn'}
              onClick={() => setView('kanban')}
            >
              Kanban
            </button>
            <button
              type="button"
              className={view === 'list' ? 'switch-btn active' : 'switch-btn'}
              onClick={() => setView('list')}
            >
              List
            </button>
          </div>
          <button type="button" className="btn sm" onClick={() => setShowCreate(v => !v)}>
            {showCreate ? 'Close form' : '+ Add lead'}
          </button>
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

      {showCreate && (
        <form action={createAct} className="card">
          <h2>New lead</h2>
          <div className="grid two tight">
            <label>
              Name *
              <input name="name" placeholder="Aarav Mehta" required />
            </label>
            <label>
              Company
              <input name="company" placeholder="Mehta Studio" />
            </label>
            <label>
              Phone / WhatsApp
              <input name="phone" placeholder="+91 98765 43210" />
            </label>
            <label>
              Email
              <input name="email" type="email" placeholder="aarav@company.com" />
            </label>
            <label>
              Source
              <select name="source" defaultValue="Instagram">
                {SOURCES.map(s => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Service interested in
              <select name="service_interested" defaultValue="website">
                {SERVICES.map(s => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Budget (₹)
              <input name="budget" type="number" min="0" step="500" placeholder="50000" />
            </label>
            <label>
              Expected value (₹)
              <input name="expected_value" type="number" min="0" step="500" placeholder="65000" />
            </label>
            <label>
              Stage
              <select name="stage" defaultValue="new">
                {stages.map(st => (
                  <option key={st.slug} value={st.slug}>
                    {st.label}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Next follow-up date
              <input name="next_follow_up" type="date" />
            </label>
          </div>
          <label>
            Notes
            <textarea name="notes" rows={2} placeholder="Requirements, call notes, timeline..." />
          </label>
          {createState?.error && <p className="err">{createState.error}</p>}
          {createState?.ok && <p className="ok-text">{createState.message}</p>}
          <button className="btn" disabled={createPending}>
            {createPending ? 'Adding...' : 'Create lead'}
          </button>
        </form>
      )}

      <div className="filter-bar">
        <input
          type="search"
          className="grow"
          placeholder="Search leads by name, company, phone, email..."
          value={search}
          onChange={e => setSearch(e.target.value)}
        />
        <div className="chips">
          {['All', ...SOURCES].map(src => (
            <button
              key={src}
              type="button"
              className={sourceFilter === src ? 'chip active' : 'chip'}
              onClick={() => setSourceFilter(src)}
            >
              {src}
            </button>
          ))}
        </div>
      </div>

      {view === 'kanban' ? (
        <div className="kanban-board">
          {stages.map(stage => {
            const colLeads = filtered.filter(l => l.stage === stage.slug)
            const colSum = colLeads.reduce((s, l) => s + l.expected_value, 0)
            return (
              <div
                key={stage.slug}
                className="kanban-col"
                onDragOver={e => e.preventDefault()}
                onDrop={() => handleDrop(stage.slug)}
              >
                <div className="kanban-head">
                  <div className="row compact">
                    <span className="stage-dot" style={{ background: stage.color }} />
                    <strong>{stage.label}</strong>
                    <span className="tag">{colLeads.length}</span>
                  </div>
                  <small className="muted">{formatINR(colSum)}</small>
                </div>

                <div className="kanban-cards">
                  {colLeads.map(lead => {
                    const wa = buildWhatsAppLink(
                      lead.phone,
                      `Hi ${lead.name}, following up from XyvorA regarding your ${lead.service_interested} inquiry!`
                    )
                    const mail = buildMailtoLink(
                      lead.email,
                      `XyvorA — ${lead.service_interested} proposal`,
                      `Hi ${lead.name},\n\nThanks for connecting with XyvorA regarding ${lead.service_interested}. Let's schedule a quick call to discuss next steps.`
                    )
                    return (
                      <div
                        key={lead.id}
                        className="kanban-card"
                        draggable
                        onDragStart={() => setDragId(lead.id)}
                      >
                        <div className="row">
                          <strong>{lead.name}</strong>
                          <span className="tag">{lead.source}</span>
                        </div>
                        {lead.company && <small className="muted">{lead.company}</small>}
                        <div className="row compact wrap-row">
                          <span className="pill">{lead.service_interested}</span>
                          <span className="ok-text">{formatINR(lead.expected_value)}</span>
                        </div>
                        {lead.next_follow_up && (
                          <small className="muted">Follow-up: {formatDate(lead.next_follow_up)}</small>
                        )}
                        {lead.stage === 'lost' && lead.lost_reason && (
                          <small className="err">Lost: {lead.lost_reason}</small>
                        )}

                        <div className="kanban-actions">
                          {wa && (
                            <a href={wa} target="_blank" rel="noreferrer" className="ghost xs">
                              WhatsApp
                            </a>
                          )}
                          {mail && (
                            <a href={mail} className="ghost xs">
                              Email
                            </a>
                          )}
                          <button
                            type="button"
                            className="ghost xs"
                            onClick={() => setLoggingLead(lead)}
                          >
                            Log
                          </button>
                          <button
                            type="button"
                            className="ghost xs"
                            onClick={() => setEditing(lead)}
                          >
                            Edit
                          </button>
                          {!lead.converted_client_id ? (
                            <button
                              type="button"
                              className="btn xs"
                              onClick={() => setConverting(lead)}
                            >
                              Convert
                            </button>
                          ) : (
                            <Link href={`/admin/clients/${lead.converted_client_id}`} className="tag">
                              Converted
                            </Link>
                          )}
                        </div>
                      </div>
                    )
                  })}
                  {colLeads.length === 0 && <p className="muted small-note">Drop lead here</p>}
                </div>
              </div>
            )
          })}
        </div>
      ) : (
        <div className="card table-card">
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Lead</th>
                  <th>Source</th>
                  <th>Service</th>
                  <th>Expected</th>
                  <th>Stage</th>
                  <th>Follow-up</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map(lead => (
                  <tr key={lead.id}>
                    <td>
                      <strong>{lead.name}</strong>
                      <div className="muted">{lead.company || lead.email || lead.phone}</div>
                    </td>
                    <td>{lead.source}</td>
                    <td>{lead.service_interested}</td>
                    <td>{formatINR(lead.expected_value)}</td>
                    <td>
                      <select
                        value={lead.stage}
                        onChange={e => handleStageSelect(lead.id, e.target.value)}
                      >
                        {stages.map(st => (
                          <option key={st.slug} value={st.slug}>
                            {st.label}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td>{formatDate(lead.next_follow_up)}</td>
                    <td>
                      <div className="row compact">
                        <button type="button" className="ghost sm" onClick={() => setEditing(lead)}>
                          Edit
                        </button>
                        {!lead.converted_client_id && (
                          <button type="button" className="btn sm" onClick={() => setConverting(lead)}>
                            Convert
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {editing && (
        <div className="modal" onClick={() => setEditing(null)}>
          <form
            action={editAct}
            className="card modal-card"
            onClick={e => e.stopPropagation()}
          >
            <div className="row">
              <h2>Edit Lead: {editing.name}</h2>
              <button type="button" className="x" onClick={() => setEditing(null)}>
                ✕
              </button>
            </div>
            <input type="hidden" name="id" value={editing.id} />
            <div className="grid two tight">
              <label>
                Name *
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
                Email
                <input name="email" type="email" defaultValue={editing.email} />
              </label>
              <label>
                Source
                <select name="source" defaultValue={editing.source}>
                  {SOURCES.map(s => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Service
                <select name="service_interested" defaultValue={editing.service_interested}>
                  {SERVICES.map(s => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Budget (₹)
                <input name="budget" type="number" defaultValue={editing.budget} />
              </label>
              <label>
                Expected value (₹)
                <input name="expected_value" type="number" defaultValue={editing.expected_value} />
              </label>
              <label>
                Stage
                <select name="stage" defaultValue={editing.stage}>
                  {stages.map(st => (
                    <option key={st.slug} value={st.slug}>
                      {st.label}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Next follow-up
                <input name="next_follow_up" type="date" defaultValue={editing.next_follow_up} />
              </label>
            </div>
            <label>
              Lost reason (if stage is Lost)
              <input name="lost_reason" defaultValue={editing.lost_reason} />
            </label>
            <label>
              Notes
              <textarea name="notes" rows={2} defaultValue={editing.notes} />
            </label>
            {editState?.error && <p className="err">{editState.error}</p>}
            {editState?.ok && <p className="ok-text">{editState.message}</p>}
            <div className="row">
              <button className="btn" disabled={editPending}>
                {editPending ? 'Saving...' : 'Save changes'}
              </button>
              <button
                type="submit"
                formAction={delAct}
                className="ghost danger-text"
                onClick={() => setEditing(null)}
              >
                Delete lead
              </button>
            </div>
          </form>
        </div>
      )}

      {converting && (
        <div className="modal" onClick={() => setConverting(null)}>
          <form
            action={convAct}
            className="card modal-card"
            onClick={e => e.stopPropagation()}
          >
            <div className="row">
              <h2>Convert Lead to Client + Project</h2>
              <button type="button" className="x" onClick={() => setConverting(null)}>
                ✕
              </button>
            </div>
            <p className="muted">
              This will create a client portal account (via magic invite link), save their profile,
              create an Active project, and mark <strong>{converting.name}</strong> as Won.
            </p>
            <input type="hidden" name="lead_id" value={converting.id} />
            <label>
              Client Email *
              <input
                name="email"
                type="email"
                defaultValue={converting.email}
                placeholder="client@company.com"
                required
              />
            </label>
            <label>
              Initial Project Title
              <input
                name="project_title"
                defaultValue={`${converting.company || converting.name} — ${converting.service_interested.toUpperCase()}`}
                required
              />
            </label>
            {convState?.error && <p className="err">{convState.error}</p>}
            <button className="btn" disabled={convPending}>
              {convPending ? 'Converting...' : 'Convert & Send Invite'}
            </button>
          </form>
        </div>
      )}

      {loggingLead && (
        <div className="modal" onClick={() => setLoggingLead(null)}>
          <form
            action={logAct}
            className="card modal-card"
            onClick={e => e.stopPropagation()}
          >
            <div className="row">
              <h2>Log Activity — {loggingLead.name}</h2>
              <button type="button" className="x" onClick={() => setLoggingLead(null)}>
                ✕
              </button>
            </div>
            <input type="hidden" name="entity_type" value="lead" />
            <input type="hidden" name="entity_id" value={loggingLead.id} />
            <input type="hidden" name="lead_id" value={loggingLead.id} />
            <label>
              Activity type
              <select name="activity_type" defaultValue="call">
                <option value="call">Call</option>
                <option value="meeting">Meeting</option>
                <option value="email">Email</option>
                <option value="note">Note</option>
              </select>
            </label>
            <label>
              Summary *
              <input name="title" placeholder="Discovery call completed, sent scope" required />
            </label>
            <label>
              Details
              <textarea name="body" rows={3} placeholder="Key points discussed..." />
            </label>
            {logState?.error && <p className="err">{logState.error}</p>}
            {logState?.ok && <p className="ok-text">{logState.message}</p>}
            <button className="btn" disabled={logPending}>
              {logPending ? 'Saving...' : 'Save activity'}
            </button>
          </form>
        </div>
      )}
    </div>
  )
}
