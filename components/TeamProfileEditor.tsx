'use client'
import { useActionState, useState } from 'react'
import { updateTeamOwnProfile } from '../lib/actions/tiers'
import type { ActionState } from '../app/actions'

export default function TeamProfileEditor({
  profile,
}: {
  profile: {
    name: string
    email: string
    role: string
    phone: string
    skills: string
    availability: string
    avatarUrl: string
  }
}) {
  const [avatarUrl, setAvatarUrl] = useState(profile.avatarUrl)
  const [uploading, setUploading] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)
  const [state, act, pending] = useActionState<ActionState, FormData>(updateTeamOwnProfile, null)

  const initials = (profile.name || profile.email || 'T')
    .split(/\s+/)
    .slice(0, 2)
    .map(w => w[0]?.toUpperCase() || '')
    .join('')

  async function onUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    setUploading(true)
    setMsg(null)
    try {
      const fd = new FormData()
      fd.append('avatar', file)
      const res = await fetch('/api/profile/avatar', { method: 'POST', body: fd })
      const data = (await res.json()) as { avatarUrl?: string; error?: string }
      if (res.ok && data.avatarUrl) {
        setAvatarUrl(data.avatarUrl)
        setMsg('Photo updated!')
      } else setMsg(data.error || 'Upload failed')
    } finally {
      setUploading(false)
    }
  }

  return (
    <div>
      <div className="page-head">
        <div>
          <h1>My Profile</h1>
          <p className="muted">Update your photo, skills, contact info &amp; availability status.</p>
        </div>
      </div>

      <div className="card">
        <div className="avatar-upload-row">
          {avatarUrl ? (
            <img src={avatarUrl} alt={profile.name} className="avatar-lg" />
          ) : (
            <span className="avatar-lg avatar-fallback">{initials}</span>
          )}
          <div className="avatar-upload-controls">
            <label className="btn sm upload-btn">
              {uploading ? 'Uploading...' : 'Upload photo'}
              <input type="file" accept="image/*" onChange={onUpload} hidden />
            </label>
            {msg && <small className="ok-text">{msg}</small>}
          </div>
        </div>

        <div className="divider" />

        <form action={act} className="stack-form">
          <div className="grid two tight">
            <label>
              Full name *
              <input name="name" defaultValue={profile.name} required />
            </label>
            <label>
              Email
              <input value={profile.email} disabled className="muted-input" />
            </label>
            <label>
              Phone / WhatsApp
              <input name="phone" defaultValue={profile.phone} />
            </label>
            <label>
              Availability
              <select name="availability" defaultValue={profile.availability}>
                <option value="Available">Available</option>
                <option value="Busy">Busy</option>
                <option value="On Leave">On Leave</option>
              </select>
            </label>
          </div>
          <label>
            Skills (comma separated)
            <input name="skills" defaultValue={profile.skills} placeholder="Figma, Next.js, Video Editing, SEO" />
          </label>
          {state?.error && <p className="err">{state.error}</p>}
          {state?.ok && <p className="ok-text">{state.message}</p>}
          <button className="btn" disabled={pending}>
            {pending ? 'Saving...' : 'Save profile'}
          </button>
        </form>
      </div>
    </div>
  )
}
