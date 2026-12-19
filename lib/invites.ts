import { admin } from './sb'
import { sendEmail } from './integrations/resend'

function siteUrl() {
  return (
    process.env.NEXT_PUBLIC_SITE_URL?.trim().replace(/\/$/, '') ||
    (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : 'http://localhost:3000')
  )
}

/**
 * Creates a user (if new) and generates a passwordless invite / magic link.
 * Sends via Resend when configured, and always returns the link as a copyable fallback
 * so no passwords are ever generated or displayed on screen.
 */
export async function createInviteLink({
  email,
  name,
  role,
  userMetadata,
}: {
  email: string
  name: string
  role: 'client' | 'admin' | 'manager' | 'member'
  userMetadata?: Record<string, unknown>
}): Promise<{
  ok: boolean
  userId?: string
  inviteUrl?: string
  emailed?: boolean
  error?: string
}> {
  const db = admin()
  const cleanEmail = email.trim().toLowerCase()
  const redirectTo = `${siteUrl()}/auth/callback`

  const { data: linkData, error: linkErr } = await db.auth.admin.generateLink({
    type: 'invite',
    email: cleanEmail,
    options: {
      redirectTo,
      data: { ...(userMetadata ?? {}), name },
    },
  })

  let userId = linkData?.user?.id
  let actionLink = linkData?.properties?.action_link

  if (linkErr) {
    // If user already exists in auth.users, issue a magic link instead
    if (linkErr.message.toLowerCase().includes('already') || linkErr.message.toLowerCase().includes('registered')) {
      const { data: magicData, error: magicErr } = await db.auth.admin.generateLink({
        type: 'magiclink',
        email: cleanEmail,
        options: { redirectTo },
      })
      if (magicErr || !magicData?.user) {
        return { ok: false, error: magicErr?.message ?? linkErr.message }
      }
      userId = magicData.user.id
      actionLink = magicData.properties?.action_link
    } else {
      return { ok: false, error: linkErr.message }
    }
  }

  if (!userId) {
    return { ok: false, error: 'Could not resolve user account.' }
  }

  const { error: profileErr } = await db.from('profiles').upsert(
    {
      id: userId,
      email: cleanEmail,
      name,
      role,
      active: true,
    },
    { onConflict: 'id' }
  )
  if (profileErr) return { ok: false, error: profileErr.message }

  let emailed = false
  if (actionLink) {
    const emailRes = await sendEmail({
      to: cleanEmail,
      subject: `You're invited to XyvorA Portal`,
      html: `
        <div style="font-family:Segoe UI,Arial,sans-serif;max-width:520px;margin:0 auto;padding:24px;color:#0f172a">
          <h2 style="margin:0 0 12px;color:#1e3a5f">Welcome to XyvorA</h2>
          <p style="margin:0 0 16px;line-height:1.55">Hi ${name},</p>
          <p style="margin:0 0 20px;line-height:1.55">
            Your XyvorA account is ready. Click the secure one-time sign-in link below to access your portal:
          </p>
          <p style="margin:0 0 24px">
            <a href="${actionLink}" style="display:inline-block;background:#0f766e;color:#ffffff;padding:11px 20px;border-radius:8px;text-decoration:none;font-weight:600">
              Open XyvorA Portal
            </a>
          </p>
          <p style="font-size:13px;color:#64748b">If the button doesn't work, copy this URL:<br/>${actionLink}</p>
        </div>
      `,
    })
    emailed = emailRes.sent
  }

  return { ok: true, userId, inviteUrl: actionLink, emailed }
}

export async function generateMagicLoginLink(email: string, name?: string) {
  const cleanEmail = email.trim().toLowerCase()
  const redirectTo = `${siteUrl()}/auth/callback`
  const { data, error } = await admin().auth.admin.generateLink({
    type: 'magiclink',
    email: cleanEmail,
    options: { redirectTo },
  })
  if (error || !data?.properties?.action_link) {
    return { ok: false, error: error?.message ?? 'Could not generate magic link.' }
  }

  const link = data.properties.action_link
  const emailRes = await sendEmail({
    to: cleanEmail,
    subject: 'Your XyvorA Portal Sign-In Link',
    html: `
      <div style="font-family:Segoe UI,Arial,sans-serif;max-width:520px;margin:0 auto;padding:24px;color:#0f172a">
        <h2 style="margin:0 0 12px;color:#1e3a5f">Sign in to XyvorA</h2>
        <p style="margin:0 0 16px;line-height:1.55">Hi ${name || 'there'}, click below to sign in securely:</p>
        <p style="margin:0 0 20px">
          <a href="${link}" style="display:inline-block;background:#0f766e;color:#ffffff;padding:11px 20px;border-radius:8px;text-decoration:none;font-weight:600">
            Sign in to Portal
          </a>
        </p>
      </div>
    `,
  })

  return { ok: true, inviteUrl: link, emailed: emailRes.sent }
}
