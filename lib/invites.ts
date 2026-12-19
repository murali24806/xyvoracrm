import { admin } from './sb'
import { sendEmail } from './integrations/resend'

function siteUrl() {
  return (
    process.env.NEXT_PUBLIC_SITE_URL?.trim().replace(/\/$/, '') ||
    (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : 'http://localhost:3000')
  )
}

function buildAppVerifyLink({
  hashedToken,
  type,
  fallbackActionLink,
}: {
  hashedToken?: string | null
  type: 'invite' | 'magiclink'
  fallbackActionLink?: string | null
}): string | undefined {
  if (hashedToken) {
    return `${siteUrl()}/auth/callback?token_hash=${encodeURIComponent(hashedToken)}&type=${type}`
  }
  return fallbackActionLink ?? undefined
}

/**
 * Creates a user (if new) and generates a passwordless invite / magic link.
 * Uses direct server-verified `token_hash` links pointing to `/auth/callback`
 * so users land directly logged-in inside `/admin` or `/dashboard`.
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
  let actionLink = buildAppVerifyLink({
    hashedToken: linkData?.properties?.hashed_token,
    type: 'invite',
    fallbackActionLink: linkData?.properties?.action_link,
  })

  if (linkErr) {
    // If user already exists in auth.users, issue a magic link instead
    if (
      linkErr.message.toLowerCase().includes('already') ||
      linkErr.message.toLowerCase().includes('registered')
    ) {
      const { data: magicData, error: magicErr } = await db.auth.admin.generateLink({
        type: 'magiclink',
        email: cleanEmail,
        options: { redirectTo },
      })
      if (magicErr || !magicData?.user) {
        return { ok: false, error: magicErr?.message ?? linkErr.message }
      }
      userId = magicData.user.id
      actionLink = buildAppVerifyLink({
        hashedToken: magicData?.properties?.hashed_token,
        type: 'magiclink',
        fallbackActionLink: magicData?.properties?.action_link,
      })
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
            <a href="${actionLink}" style="display:inline-block;background:#1e3a5f;color:#ffffff;padding:12px 22px;border-radius:8px;text-decoration:none;font-weight:600">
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

export async function createAccountWithCredentials({
  email,
  password,
  name,
  role,
  phone,
  userMetadata,
}: {
  email: string
  password: string
  name: string
  role: 'client' | 'admin' | 'manager' | 'member'
  phone?: string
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
  const portalUrl = siteUrl()
  const redirectTo = `${portalUrl}/auth/callback`

  let userId: string | undefined

  // Create user with the admin-supplied password (email pre-confirmed)
  const { data: created, error: createErr } = await db.auth.admin.createUser({
    email: cleanEmail,
    password,
    email_confirm: true,
    user_metadata: { ...(userMetadata ?? {}), name, phone: phone || '' },
  })

  if (created?.user?.id) {
    userId = created.user.id
  } else if (
    createErr &&
    (createErr.message.toLowerCase().includes('already') ||
      createErr.message.toLowerCase().includes('registered'))
  ) {
    // Existing user: locate by email and update password so credentials match
    const { data: listData, error: listErr } = await db.auth.admin.listUsers({
      perPage: 1000,
    })
    if (listErr) return { ok: false, error: listErr.message }
    const users = (listData?.users ?? []) as Array<{
      id: string
      email?: string
      user_metadata?: Record<string, unknown>
    }>
    const existing = users.find(u => u.email?.toLowerCase() === cleanEmail)
    if (!existing) return { ok: false, error: createErr.message }
    const { error: updErr } = await db.auth.admin.updateUserById(existing.id, {
      password,
      email_confirm: true,
      user_metadata: { ...(existing.user_metadata ?? {}), name, phone: phone || '' },
    })
    if (updErr) return { ok: false, error: updErr.message }
    userId = existing.id
  } else {
    return { ok: false, error: createErr?.message ?? 'Could not create team member account.' }
  }

  const { error: profileErr } = await db.from('profiles').upsert(
    {
      id: userId,
      email: cleanEmail,
      name,
      role,
      phone: phone || null,
      active: true,
    },
    { onConflict: 'id' }
  )
  if (profileErr) return { ok: false, error: profileErr.message }

  // Generate direct one-click magic link
  let actionLink: string | undefined
  const { data: magicData } = await db.auth.admin.generateLink({
    type: 'magiclink',
    email: cleanEmail,
    options: { redirectTo },
  })
  actionLink = buildAppVerifyLink({
    hashedToken: magicData?.properties?.hashed_token,
    type: 'magiclink',
    fallbackActionLink: magicData?.properties?.action_link,
  })

  const roleText =
    role === 'admin'
      ? 'Admin'
      : role === 'manager'
        ? 'Manager'
        : role === 'client'
          ? 'Client'
          : 'Designer / Developer'
  const portalKind = role === 'client' ? 'Client Portal' : 'Team Portal'
  const safeName = name.replace(/</g, '&lt;').replace(/>/g, '&gt;')
  const safePass = password.replace(/</g, '&lt;').replace(/>/g, '&gt;')

  const emailRes = await sendEmail({
    to: cleanEmail,
    subject: `Your XyvorA ${portalKind} Account & Login Credentials`,
    html: `
      <div style="font-family:Segoe UI,Arial,sans-serif;max-width:540px;margin:0 auto;padding:24px;color:#0f2137;background:#ffffff;border:1px solid #d7e2ef;border-radius:12px">
        <h2 style="margin:0 0 12px;color:#1e3a5f">Welcome to XyvorA</h2>
        <p style="margin:0 0 14px;line-height:1.55">Hi ${safeName},</p>
        <p style="margin:0 0 18px;line-height:1.55">
          Your XyvorA ${portalKind.toLowerCase()} account has been created as <strong>${roleText}</strong>. You can sign in instantly with the one-click link below or use your login credentials anytime:
        </p>
        <div style="background:#f1f5fa;border:1px solid #c6d8ec;border-radius:10px;padding:14px 16px;margin:0 0 20px;font-size:14px;line-height:1.7">
          <div><strong>Portal URL:</strong> <a href="${portalUrl}" style="color:#1e3a5f">${portalUrl}</a></div>
          <div><strong>Email:</strong> ${cleanEmail}</div>
          <div><strong>Password:</strong> <code style="background:#ffffff;border:1px solid #cbd5e1;padding:2px 6px;border-radius:5px;color:#1e3a5f">${safePass}</code></div>
        </div>
        ${
          actionLink
            ? `<p style="margin:0 0 22px">
                <a href="${actionLink}" style="display:inline-block;background:#1e3a5f;color:#ffffff;padding:12px 22px;border-radius:8px;text-decoration:none;font-weight:600">
                  Open XyvorA Portal
                </a>
              </p>
              <p style="font-size:12px;color:#64748b;word-break:break-all">If the button doesn't work, copy this link:<br/>${actionLink}</p>`
            : ''
        }
        <p style="font-size:12px;color:#64748b;margin-top:18px">For security, please change your password after signing in if needed.</p>
      </div>
    `,
  })

  return { ok: true, userId, inviteUrl: actionLink, emailed: emailRes.sent }
}

export const createTeamMemberWithCredentials = createAccountWithCredentials

export async function generateMagicLoginLink(email: string, name?: string) {
  const cleanEmail = email.trim().toLowerCase()
  const redirectTo = `${siteUrl()}/auth/callback`
  const { data, error } = await admin().auth.admin.generateLink({
    type: 'magiclink',
    email: cleanEmail,
    options: { redirectTo },
  })
  if (error || !data?.properties) {
    return { ok: false, error: error?.message ?? 'Could not generate magic link.' }
  }

  const link = buildAppVerifyLink({
    hashedToken: data.properties.hashed_token,
    type: 'magiclink',
    fallbackActionLink: data.properties.action_link,
  })
  if (!link) return { ok: false, error: 'Could not generate magic link.' }

  const emailRes = await sendEmail({
    to: cleanEmail,
    subject: 'Your XyvorA Portal Sign-In Link',
    html: `
      <div style="font-family:Segoe UI,Arial,sans-serif;max-width:520px;margin:0 auto;padding:24px;color:#0f172a">
        <h2 style="margin:0 0 12px;color:#1e3a5f">Sign in to XyvorA</h2>
        <p style="margin:0 0 16px;line-height:1.55">Hi ${name || 'there'}, click below to sign in securely:</p>
        <p style="margin:0 0 20px">
          <a href="${link}" style="display:inline-block;background:#1e3a5f;color:#ffffff;padding:12px 22px;border-radius:8px;text-decoration:none;font-weight:600">
            Sign in to Portal
          </a>
        </p>
        <p style="font-size:13px;color:#64748b">If the button doesn't work, copy this URL:<br/>${link}</p>
      </div>
    `,
  })

  return { ok: true, inviteUrl: link, emailed: emailRes.sent }
}
