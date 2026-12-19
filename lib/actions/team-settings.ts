'use server'
import { revalidatePath } from 'next/cache'
import { admin, requireAdmin } from '../sb'
import { createInviteLink } from '../invites'
import { logActivity } from '../audit'
import { runDailyAutomation } from '../cron/daily-runner'
import type { ActionState } from '../../app/actions'

const s = (f: FormData, k: string) => String(f.get(k) ?? '').trim()

export async function inviteTeamMember(_: ActionState, f: FormData): Promise<ActionState> {
  const actor = await requireAdmin()
  const name = s(f, 'name')
  const email = s(f, 'email').toLowerCase()
  const phone = s(f, 'phone')
  const rawRole = s(f, 'role')
  const role: 'admin' | 'manager' | 'member' =
    rawRole === 'admin' || rawRole === 'manager' ? rawRole : 'member'

  if (!name || !email) {
    return { ok: false, error: 'Name and email are required.' }
  }

  const res = await createInviteLink({
    email,
    name,
    role,
    userMetadata: { phone },
  })
  if (!res.ok || !res.userId) return { ok: false, error: res.error ?? 'Failed to invite team member.' }

  await admin().from('profiles').update({ phone: phone || null }).eq('id', res.userId)
  await logActivity({
    entityType: 'team',
    entityId: res.userId,
    activityType: 'audit',
    title: `Invited team member ${name} (${role})`,
    actor,
  })

  revalidatePath('/admin/team')
  return {
    ok: true,
    inviteUrl: res.inviteUrl,
    emailed: res.emailed,
    message: res.emailed
      ? `Invite sent to ${email} as ${role}.`
      : `Team member "${name}" added. Copy their one-time invite link below.`,
  }
}

export async function updateTeamMember(
  userId: string,
  updates: { role?: string; active?: boolean }
): Promise<{ ok: boolean; error?: string }> {
  const actor = await requireAdmin()
  if (userId === actor.id && updates.active === false) {
    return { ok: false, error: 'Cannot deactivate your own account.' }
  }

  const db = admin()
  const patch: Record<string, unknown> = {}
  if (updates.role) patch.role = updates.role
  if (typeof updates.active === 'boolean') patch.active = updates.active

  const { error } = await db.from('profiles').update(patch).eq('id', userId)
  if (error) return { ok: false, error: error.message }

  if (typeof updates.active === 'boolean') {
    await db.auth.admin.updateUserById(userId, {
      ban_duration: updates.active ? 'none' : '876000h',
    })
  }

  await logActivity({
    entityType: 'team',
    entityId: userId,
    activityType: 'audit',
    title: `Updated team member permissions`,
    body: JSON.stringify(patch),
    actor,
  })

  revalidatePath('/admin/team')
  return { ok: true }
}

export async function updateAgencySettings(_: ActionState, f: FormData): Promise<ActionState> {
  const actor = await requireAdmin()
  const payload = {
    id: 1,
    agency_name: s(f, 'agency_name') || 'XyvorA',
    tagline: s(f, 'tagline') || null,
    logo_url: s(f, 'logo_url') || '/logo.png',
    email: s(f, 'email') || null,
    phone: s(f, 'phone') || null,
    website: s(f, 'website') || null,
    gst_number: s(f, 'gst_number') || null,
    address: s(f, 'address') || null,
    bank_name: s(f, 'bank_name') || null,
    bank_account_name: s(f, 'bank_account_name') || null,
    bank_account_number: s(f, 'bank_account_number') || null,
    bank_ifsc: s(f, 'bank_ifsc') || null,
    upi_id: s(f, 'upi_id') || null,
    invoice_prefix: (s(f, 'invoice_prefix') || 'XYV').toUpperCase(),
    invoice_terms: s(f, 'invoice_terms') || null,
    email_templates: {
      invoice: s(f, 'tpl_invoice'),
      overdue: s(f, 'tpl_overdue'),
      renewal: s(f, 'tpl_renewal'),
      invite: s(f, 'tpl_invite'),
    },
    updated_at: new Date().toISOString(),
  }

  const { error } = await admin().from('agency_settings').upsert(payload)
  if (error) return { ok: false, error: error.message }

  await logActivity({
    entityType: 'settings',
    activityType: 'audit',
    title: 'Updated agency profile & templates',
    actor,
  })

  revalidatePath('/admin/settings')
  revalidatePath('/admin/invoices')
  return { ok: true, message: 'Agency settings saved.' }
}

export async function triggerDailyAutomationNow(): Promise<{
  ok: boolean
  summary?: string
  error?: string
}> {
  await requireAdmin()
  try {
    const result = await runDailyAutomation()
    revalidatePath('/admin')
    revalidatePath('/admin/invoices')
    revalidatePath('/admin/renewals')
    return {
      ok: true,
      summary: `Marked ${result.markedOverdue} overdue, sent ${result.overdueEmailsSent} overdue reminders, ${result.renewalEmailsSent} renewal reminders, ${result.digestEmailsSent} digest email(s).`,
    }
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Automation run failed.' }
  }
}
