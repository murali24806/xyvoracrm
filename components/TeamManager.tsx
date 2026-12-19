'use client'
import { useActionState, useState } from 'react'
import { inviteTeamMember, updateTeamMember } from '../lib/actions/team-settings'
import type { ActionState } from '../app/actions'
import { roleLabel } from '../lib/roles'
import InviteBanner from './InviteBanner'

export type TeamMember = {
  id: string
  name: string
  email: string
  phone: string
  role: string
  active: boolean
}

export default function TeamManager({
  members,
  currentUserId,
}: {
  members: TeamMember[]
  currentUserId: string
}) {
  const [banner, setBanner] = useState<{ message?: string; inviteUrl?: string; emailed?: boolean } | null>(null)
  const [password, setPassword] = useState('')
  const [showPass, setShowPass] = useState(false)
  const [state, act, pending] = useActionState<ActionState, FormData>(
    async (prev, fd) => {
      const res = await inviteTeamMember(prev, fd)
      if (res?.ok) {
        setBanner({ message: res.message, inviteUrl: res.inviteUrl, emailed: res.emailed })
        setPassword('')
      }
      return res
    },
    null
  )

  function generatePassword() {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789!@#$'
    let out = ''
    for (let i = 0; i < 12; i++) {
      out += chars[Math.floor(Math.random() * chars.length)]
    }
    setPassword(out)
    setShowPass(true)
  }

  return (
    <div>
      <div className="page-head">
        <div>
          <h1>Team &amp; Roles</h1>
          <p className="muted">Invite staff members and manage role-based portal permissions.</p>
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
        <form action={act} className="card">
          <h2>Add team member &amp; login credentials</h2>
          <label>
            Full name *
            <input name="name" placeholder="Kiran Verma" required />
          </label>
          <label>
            Email (Login ID) *
            <input name="email" type="email" placeholder="kiran@xyvora.in" required />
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
              Sent to the team member&apos;s email along with their one-click portal login link.
            </small>
          </label>
          <label>
            Phone
            <input name="phone" placeholder="+91 98765 43210" />
          </label>
          <label>
            Role
            <select name="role" defaultValue="member">
              <option value="member">Designer / Developer</option>
              <option value="manager">Manager</option>
              <option value="admin">Admin</option>
            </select>
          </label>
          {state?.error && <p className="err">{state.error}</p>}
          <button className="btn sm" disabled={pending}>
            {pending ? 'Creating & sending...' : 'Create & send credentials'}
          </button>
        </form>

        <div className="card">
          <h2>Role permissions matrix</h2>
          <div className="stack-list">
            <div className="attention-item">
              <div>
                <strong>Admin</strong>
                <small className="muted">
                  Full access: revenue, invoices, proposals, payments, team, settings, audit log, leads, clients, projects.
                </small>
              </div>
              <span className="pill ok">Full</span>
            </div>
            <div className="attention-item">
              <div>
                <strong>Manager</strong>
                <small className="muted">
                  Leads, clients, projects, milestones, tasks, files, renewals &amp; reminders. No access to revenue or invoices.
                </small>
              </div>
              <span className="pill">Ops</span>
            </div>
            <div className="attention-item">
              <div>
                <strong>Designer / Developer</strong>
                <small className="muted">
                  Sees only assigned projects, milestones, tasks, files, and project comments.
                </small>
              </div>
              <span className="pill hold">Assigned</span>
            </div>
            <div className="attention-item">
              <div>
                <strong>Client</strong>
                <small className="muted">
                  Sees only own projects, prototype previews, milestones, deliverables, own invoices &amp; renewals.
                </small>
              </div>
              <span className="tag">Portal</span>
            </div>
          </div>
        </div>
      </div>

      <div className="card table-card">
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Name</th>
                <th>Email</th>
                <th>Role</th>
                <th>Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {members.map(m => (
                <tr key={m.id}>
                  <td>
                    <strong>{m.name}</strong>
                    {m.id === currentUserId && <span className="tag"> You</span>}
                  </td>
                  <td>{m.email}</td>
                  <td>
                    <select
                      value={m.role}
                      disabled={m.id === currentUserId}
                      onChange={async e => {
                        await updateTeamMember(m.id, { role: e.target.value })
                        window.location.reload()
                      }}
                    >
                      <option value="admin">Admin</option>
                      <option value="manager">Manager</option>
                      <option value="member">{roleLabel('member')}</option>
                    </select>
                  </td>
                  <td>
                    <span className={m.active ? 'pill ok' : 'pill danger-pill'}>
                      {m.active ? 'Active' : 'Deactivated'}
                    </span>
                  </td>
                  <td>
                    {m.id !== currentUserId && (
                      <button
                        type="button"
                        className="ghost xs"
                        onClick={async () => {
                          await updateTeamMember(m.id, { active: !m.active })
                          window.location.reload()
                        }}
                      >
                        {m.active ? 'Deactivate' : 'Activate'}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
