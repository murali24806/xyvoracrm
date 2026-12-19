'use client'
import { useState } from 'react'

export default function InviteBanner({
  message,
  inviteUrl,
  emailed,
  onClose,
}: {
  message?: string
  inviteUrl?: string
  emailed?: boolean
  onClose: () => void
}) {
  const [copied, setCopied] = useState(false)

  async function copyLink() {
    if (!inviteUrl) return
    try {
      await navigator.clipboard.writeText(inviteUrl)
      setCopied(true)
      setTimeout(() => setCopied(false), 2500)
    } catch {}
  }

  return (
    <div className="creds-banner" role="status">
      <div className="row">
        <div>
          <strong>{message || 'Invite link ready'}</strong>
          <p className="muted">
            {emailed
              ? 'An email invitation with this secure one-time sign-in link was sent via Resend.'
              : 'No password is displayed for security. Share this one-time magic invite link with the user.'}
          </p>
        </div>
        <div className="row compact">
          {inviteUrl && (
            <button type="button" className="btn sm" onClick={copyLink}>
              {copied ? 'Copied link' : 'Copy invite link'}
            </button>
          )}
          <button type="button" className="ghost sm" onClick={onClose}>
            Dismiss
          </button>
        </div>
      </div>
      {inviteUrl && <pre className="creds-box">{inviteUrl}</pre>}
    </div>
  )
}
