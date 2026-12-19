'use server'
import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import {
  admin,
  isStaffRole,
  me,
  requireAdmin,
  requireManagerOrAdmin,
  requireUser,
  server,
} from '../lib/sb'
import { parseSecret, serializeSecret } from '../lib/secrets'
import { createAccountWithCredentials, generateMagicLoginLink } from '../lib/invites'
import { logActivity } from '../lib/audit'
import { recalculateProjectProgressFromMilestones } from '../lib/invoices'
import { sendEmail } from '../lib/integrations/resend'

export type ActionState = {
  ok?: boolean
  message?: string
  error?: string
  inviteUrl?: string
  emailed?: boolean
  clientId?: string
  projectId?: string
} | null

const s = (f: FormData, k: string) => String(f.get(k) ?? '').trim()

function normalizeUrl(raw: string) {
  const val = raw.trim()
  if (!val) return ''
  if (/^https?:\/\//i.test(val)) return val
  if (/^javascript:/i.test(val)) return ''
  return `https://${val}`
}

export async function login(_: string | null, f: FormData): Promise<string | null> {
  const email = s(f, 'email').toLowerCase()
  const password = s(f, 'password')
  if (!email || !password) return 'Please enter your email and password.'
  const sb = await server()
  const { data, error } = await sb.auth.signInWithPassword({ email, password })
  if (error || !data.user) {
    if (error?.message?.toLowerCase().includes('banned')) {
      return 'Your portal access is currently paused. Contact XyvorA.'
    }
    return 'Wrong email or password.'
  }
  const { data: p } = await admin()
    .from('profiles')
    .select('*')
    .eq('id', data.user.id)
    .single()
  if (p && p.active === false) {
    await sb.auth.signOut()
    return 'Your account is deactivated. Contact XyvorA.'
  }
  redirect(isStaffRole(p?.role ?? 'client') ? '/admin' : '/dashboard')
}

export async function requestMagicLink(_: ActionState, f: FormData): Promise<ActionState> {
  const email = s(f, 'email').toLowerCase()
  if (!email) return { ok: false, error: 'Please enter your email address.' }
  const { data: profile } = await admin()
    .from('profiles')
    .select('name,active')
    .eq('email', email)
    .single()
  if (!profile || profile.active === false) {
    return { ok: true, message: 'If an active account exists for this email, a sign-in link has been issued.' }
  }
  const res = await generateMagicLoginLink(email, profile.name ?? undefined)
  if (!res.ok) return { ok: false, error: res.error }
  return {
    ok: true,
    emailed: res.emailed,
    message: res.emailed
      ? 'Sign-in link sent to your email.'
      : 'Email delivery is not configured yet—ask your XyvorA contact for your invite link.',
  }
}

export async function logout() {
  await (await server()).auth.signOut()
  redirect('/')
}

export async function addClient(_: ActionState, f: FormData): Promise<ActionState> {
  const actor = await requireManagerOrAdmin()
  const name = s(f, 'name')
  const email = s(f, 'email').toLowerCase()
  const password = s(f, 'password')
  const company = s(f, 'company')
  const phone = s(f, 'phone')
  const gstNumber = s(f, 'gst_number')
  const address = s(f, 'address')
  const website = normalizeUrl(s(f, 'website'))
  const industry = s(f, 'industry')
  const source = s(f, 'source') || 'direct'
  const tagsRaw = s(f, 'tags')
  const adminNote = s(f, 'admin_note')

  if (!name || !email) {
    return { ok: false, error: 'Client name and valid email are required.' }
  }
  if (!password || password.length < 6) {
    return { ok: false, error: 'Please enter a login password (at least 6 characters).' }
  }

  const invite = await createAccountWithCredentials({
    email,
    password,
    name,
    role: 'client',
    phone,
    userMetadata: { company, phone, admin_note: adminNote },
  })
  if (!invite.ok || !invite.userId) {
    return { ok: false, error: invite.error ?? 'Could not invite client.' }
  }

  const tags = tagsRaw
    ? tagsRaw
        .split(',')
        .map(t => t.trim())
        .filter(Boolean)
    : []

  const db = admin()
  await db.from('profiles').update({ phone: phone || null }).eq('id', invite.userId)
  await db.from('client_details').upsert({
    client_id: invite.userId,
    company: company || null,
    phone: phone || null,
    gst_number: gstNumber || null,
    address: address || null,
    website: website || null,
    industry: industry || null,
    source: source || null,
    tags,
    admin_note: adminNote || null,
    updated_at: new Date().toISOString(),
  })

  await logActivity({
    entityType: 'client',
    entityId: invite.userId,
    clientId: invite.userId,
    activityType: 'audit',
    title: `Client added: ${name}`,
    body: company ? `Company: ${company}` : undefined,
    actor,
  })

  revalidatePath('/admin')
  revalidatePath('/admin/clients')
  return {
    ok: true,
    clientId: invite.userId,
    inviteUrl: invite.inviteUrl,
    emailed: invite.emailed,
    message: invite.emailed
      ? `Client created & login credentials + one-click link sent to ${email}.`
      : `Client "${name}" created with password. Email could not be sent — share their one-time link below.`,
  }
}

export async function updateClient(_: ActionState, f: FormData): Promise<ActionState> {
  const actor = await requireManagerOrAdmin()
  const id = s(f, 'id')
  const name = s(f, 'name')
  const company = s(f, 'company')
  const phone = s(f, 'phone')
  const gstNumber = s(f, 'gst_number')
  const address = s(f, 'address')
  const website = normalizeUrl(s(f, 'website'))
  const industry = s(f, 'industry')
  const source = s(f, 'source')
  const tagsRaw = s(f, 'tags')
  const adminNote = s(f, 'admin_note')
  if (!id || !name) return { ok: false, error: 'Client name is required.' }

  const db = admin()
  const { error: pErr } = await db
    .from('profiles')
    .update({ name, phone: phone || null })
    .eq('id', id)
  if (pErr) return { ok: false, error: pErr.message }

  const { error: uErr } = await db.auth.admin.updateUserById(id, {
    user_metadata: { company, phone, admin_note: adminNote },
  })
  if (uErr) return { ok: false, error: uErr.message }

  const tags = tagsRaw
    ? tagsRaw
        .split(',')
        .map(t => t.trim())
        .filter(Boolean)
    : []

  await db.from('client_details').upsert({
    client_id: id,
    company: company || null,
    phone: phone || null,
    gst_number: gstNumber || null,
    address: address || null,
    website: website || null,
    industry: industry || null,
    source: source || null,
    tags,
    admin_note: adminNote || null,
    updated_at: new Date().toISOString(),
  })

  await logActivity({
    entityType: 'client',
    entityId: id,
    clientId: id,
    activityType: 'audit',
    title: `Updated client details for ${name}`,
    actor,
  })

  revalidatePath('/admin')
  revalidatePath('/admin/clients')
  revalidatePath(`/admin/clients/${id}`)
  return { ok: true, message: `Updated details for ${name}.` }
}

export async function sendClientInvite(_: ActionState, f: FormData): Promise<ActionState> {
  const actor = await requireManagerOrAdmin()
  const id = s(f, 'id')
  const email = s(f, 'email').toLowerCase()
  const name = s(f, 'name')
  if (!email) return { ok: false, error: 'Client email is missing.' }

  const res = await generateMagicLoginLink(email, name)
  if (!res.ok) return { ok: false, error: res.error }

  if (id) {
    await logActivity({
      entityType: 'client',
      entityId: id,
      clientId: id,
      activityType: 'email',
      title: `Sent portal sign-in link to ${email}`,
      actor,
    })
  }

  revalidatePath('/admin/clients')
  if (id) revalidatePath(`/admin/clients/${id}`)
  return {
    ok: true,
    inviteUrl: res.inviteUrl,
    emailed: res.emailed,
    message: res.emailed
      ? `Magic sign-in link emailed to ${email}.`
      : 'Magic sign-in link generated. Copy and share it securely.',
  }
}

export async function toggleClientAccess(_: ActionState, f: FormData): Promise<ActionState> {
  const actor = await requireManagerOrAdmin()
  const id = s(f, 'id')
  const nextState = s(f, 'next_state')
  if (!id || id === actor.id) return { ok: false, error: 'Invalid client.' }

  const banDuration = nextState === 'suspend' ? '876000h' : 'none'
  const { error } = await admin().auth.admin.updateUserById(id, { ban_duration: banDuration })
  if (error) return { ok: false, error: error.message }

  await logActivity({
    entityType: 'client',
    entityId: id,
    clientId: id,
    activityType: 'status_change',
    title: nextState === 'suspend' ? 'Client portal access paused' : 'Client portal access restored',
    actor,
  })

  revalidatePath('/admin')
  revalidatePath('/admin/clients')
  revalidatePath(`/admin/clients/${id}`)
  return {
    ok: true,
    message: nextState === 'suspend' ? 'Client login paused.' : 'Client login restored.',
  }
}

export async function deleteClient(_: ActionState, f: FormData): Promise<ActionState> {
  const actor = await requireAdmin()
  const id = s(f, 'id')
  if (!id || id === actor.id) return { ok: false, error: 'Cannot delete this account.' }

  const { error } = await admin().auth.admin.deleteUser(id)
  if (error) return { ok: false, error: error.message }

  revalidatePath('/admin')
  revalidatePath('/admin/clients')
  return { ok: true, message: 'Client and assigned projects removed.' }
}

export async function addProject(_: ActionState, f: FormData): Promise<ActionState> {
  const actor = await requireManagerOrAdmin()
  const clientId = s(f, 'client_id')
  const title = s(f, 'title')
  const status = s(f, 'status') || 'Active'
  const serviceType = s(f, 'service_type') || 'website'
  const startDate = s(f, 'start_date') || null
  const deadline = s(f, 'deadline') || null
  const budget = Math.max(0, Number(s(f, 'budget')) || 0)
  const progress = Math.min(100, Math.max(0, Number(s(f, 'progress')) || 0))
  const notes = s(f, 'notes')
  const rawUrl = s(f, 'url')
  const url = normalizeUrl(rawUrl)
  if (rawUrl && !url) {
    return { ok: false, error: 'Please enter a valid http:// or https:// prototype link.' }
  }
  const timerEnabled = f.get('timer_enabled') === 'on'
  const timerMinutes = Math.min(1440, Math.max(1, Number(s(f, 'timer_minutes')) || 15))
  const memberIds = f.getAll('member_ids').map(v => String(v)).filter(Boolean)

  if (!clientId || !title) {
    return { ok: false, error: 'Please select a client and enter a project title.' }
  }

  const db = admin()
  const { data: created, error } = await db
    .from('projects')
    .insert({
      client_id: clientId,
      title,
      status,
      service_type: serviceType,
      start_date: startDate,
      deadline,
      budget,
      progress,
      notes: notes || null,
    })
    .select('id')
    .single()
  if (error || !created) return { ok: false, error: error?.message ?? 'Could not create project.' }

  const packed = serializeSecret({
    url,
    timerEnabled,
    timerMinutes,
    timerStartedAt: null,
  })
  if (packed) {
    const { error: secErr } = await db
      .from('project_secrets')
      .upsert({ project_id: created.id, prototype_url: packed })
    if (secErr) return { ok: false, error: secErr.message }
  }

  if (memberIds.length > 0) {
    await db
      .from('project_members')
      .insert(memberIds.map(uid => ({ project_id: created.id, user_id: uid })))
  }

  await logActivity({
    entityType: 'project',
    entityId: created.id,
    clientId,
    projectId: created.id,
    activityType: 'audit',
    title: `Created project "${title}"`,
    body: `Service: ${serviceType}`,
    actor,
  })

  revalidatePath('/admin')
  revalidatePath('/admin/projects')
  revalidatePath(`/admin/clients/${clientId}`)
  revalidatePath('/dashboard')
  return { ok: true, projectId: created.id, message: `Project "${title}" created.` }
}

export async function updateProject(_: ActionState, f: FormData): Promise<ActionState> {
  const actor = await requireManagerOrAdmin()
  const db = admin()
  const id = s(f, 'id')
  const title = s(f, 'title')
  const status = s(f, 'status')
  const serviceType = s(f, 'service_type') || 'website'
  const startDate = s(f, 'start_date') || null
  const deadline = s(f, 'deadline') || null
  const budget = Math.max(0, Number(s(f, 'budget')) || 0)
  const progress = Math.min(100, Math.max(0, Number(s(f, 'progress')) || 0))
  const notes = s(f, 'notes')
  const rawUrl = s(f, 'url')
  const url = normalizeUrl(rawUrl)
  if (rawUrl && !url) {
    return { ok: false, error: 'Please enter a valid http:// or https:// prototype link.' }
  }
  const timerEnabled = f.get('timer_enabled') === 'on'
  const timerMinutes = Math.min(1440, Math.max(1, Number(s(f, 'timer_minutes')) || 15))

  if (!id || !title) return { ok: false, error: 'Project title is required.' }

  const { data: existing } = await db
    .from('projects')
    .select('client_id,status')
    .eq('id', id)
    .single()

  const { error } = await db
    .from('projects')
    .update({
      title,
      status,
      service_type: serviceType,
      start_date: startDate,
      deadline,
      budget,
      progress,
      notes: notes || null,
    })
    .eq('id', id)
  if (error) return { ok: false, error: error.message }

  const { data: existingSec } = await db
    .from('project_secrets')
    .select('prototype_url')
    .eq('project_id', id)
    .single()
  const prev = parseSecret(existingSec?.prototype_url)
  const keepStart =
    timerEnabled && prev.timerEnabled && prev.timerMinutes === timerMinutes
      ? prev.timerStartedAt
      : null

  const packed = serializeSecret({
    url,
    timerEnabled,
    timerMinutes,
    timerStartedAt: keepStart,
  })

  const { error: secErr } = await db
    .from('project_secrets')
    .upsert({ project_id: id, prototype_url: packed })
  if (secErr) return { ok: false, error: secErr.message }

  await logActivity({
    entityType: 'project',
    entityId: id,
    clientId: existing?.client_id ?? null,
    projectId: id,
    activityType: existing?.status !== status ? 'status_change' : 'audit',
    title:
      existing?.status !== status
        ? `Project "${title}" moved from ${existing?.status} to ${status}`
        : `Updated project "${title}"`,
    actor,
  })

  revalidatePath('/admin')
  revalidatePath('/admin/projects')
  revalidatePath(`/admin/projects/${id}`)
  revalidatePath('/dashboard')
  return { ok: true, message: `Saved "${title}".` }
}

export async function resetPrototypeTimer(_: ActionState, f: FormData): Promise<ActionState> {
  const actor = await requireManagerOrAdmin()
  const id = s(f, 'id')
  if (!id) return { ok: false, error: 'Missing project id.' }

  const db = admin()
  const { data: existingSec } = await db
    .from('project_secrets')
    .select('prototype_url')
    .eq('project_id', id)
    .single()
  const prev = parseSecret(existingSec?.prototype_url)
  if (!prev.url) return { ok: false, error: 'No prototype link attached to this project.' }

  const packed = serializeSecret({ ...prev, timerStartedAt: null })
  const { error } = await db
    .from('project_secrets')
    .upsert({ project_id: id, prototype_url: packed })
  if (error) return { ok: false, error: error.message }

  await logActivity({
    entityType: 'project',
    entityId: id,
    projectId: id,
    activityType: 'audit',
    title: 'Reset prototype preview timer',
    actor,
  })

  revalidatePath('/admin')
  revalidatePath('/admin/projects')
  revalidatePath(`/admin/projects/${id}`)
  revalidatePath('/dashboard')
  return { ok: true, message: 'Prototype preview timer reset.' }
}

export async function deleteProject(_: ActionState, f: FormData): Promise<ActionState> {
  const actor = await requireManagerOrAdmin()
  const id = s(f, 'id')
  const { error } = await admin().from('projects').delete().eq('id', id)
  if (error) return { ok: false, error: error.message }

  await logActivity({
    entityType: 'project',
    entityId: id,
    activityType: 'audit',
    title: 'Deleted project',
    actor,
  })

  revalidatePath('/admin')
  revalidatePath('/admin/projects')
  revalidatePath('/dashboard')
  return { ok: true, message: 'Project deleted.' }
}

export async function clientApproveMilestone(_: ActionState, f: FormData): Promise<ActionState> {
  const user = await requireUser()
  const milestoneId = s(f, 'milestone_id')
  const decision = s(f, 'decision') === 'changes_requested' ? 'changes_requested' : 'approved'
  const feedback = s(f, 'feedback')
  if (!milestoneId) return { ok: false, error: 'Milestone id missing.' }

  const db = admin()
  const { data: milestone } = await db
    .from('milestones')
    .select('id,title,project_id,projects(client_id,title)')
    .eq('id', milestoneId)
    .single()

  const proj = milestone?.projects as unknown as { client_id: string; title: string } | null
  if (!milestone || (!isStaffRole(user.role) && proj?.client_id !== user.id)) {
    return { ok: false, error: 'Not allowed to update this milestone.' }
  }

  const { error } = await db
    .from('milestones')
    .update({
      status: decision,
      client_feedback: feedback || null,
      updated_at: new Date().toISOString(),
    })
    .eq('id', milestoneId)
  if (error) return { ok: false, error: error.message }

  await recalculateProjectProgressFromMilestones(milestone.project_id)

  await logActivity({
    entityType: 'project',
    entityId: milestone.project_id,
    clientId: proj?.client_id ?? null,
    projectId: milestone.project_id,
    activityType: 'approval',
    title:
      decision === 'approved'
        ? `Milestone approved: ${milestone.title}`
        : `Changes requested on: ${milestone.title}`,
    body: feedback || undefined,
    actor: user,
  })

  revalidatePath('/dashboard')
  revalidatePath(`/admin/projects/${milestone.project_id}`)
  revalidatePath('/admin')
  return {
    ok: true,
    message:
      decision === 'approved'
        ? `Approved "${milestone.title}".`
        : `Feedback sent for "${milestone.title}".`,
  }
}

export async function postProjectComment(_: ActionState, f: FormData): Promise<ActionState> {
  const user = await requireUser()
  const projectId = s(f, 'project_id')
  const milestoneId = s(f, 'milestone_id') || null
  const body = s(f, 'body')
  const requestedInternal = f.get('is_internal') === 'on'
  const isInternal = isStaffRole(user.role) ? requestedInternal : false

  if (!projectId || !body) return { ok: false, error: 'Comment text is required.' }

  const db = admin()
  const { data: project } = await db
    .from('projects')
    .select('id,client_id,title')
    .eq('id', projectId)
    .single()
  if (!project) return { ok: false, error: 'Project not found.' }

  if (!isStaffRole(user.role) && project.client_id !== user.id) {
    return { ok: false, error: 'Not allowed.' }
  }
  if (user.role === 'member') {
    const { data: mem } = await db
      .from('project_members')
      .select('id')
      .eq('project_id', projectId)
      .eq('user_id', user.id)
      .single()
    if (!mem) return { ok: false, error: 'Not assigned to this project.' }
  }

  const { error } = await db.from('comments').insert({
    project_id: projectId,
    milestone_id: milestoneId,
    author_id: user.id,
    author_name: user.name || user.email,
    author_role: user.role,
    body,
    is_internal: isInternal,
  })
  if (error) return { ok: false, error: error.message }

  await logActivity({
    entityType: 'project',
    entityId: projectId,
    clientId: project.client_id,
    projectId,
    activityType: 'note',
    title: isInternal ? 'Added internal project note' : `New comment on ${project.title}`,
    body: body.slice(0, 180),
    actor: user,
  })

  revalidatePath('/dashboard')
  revalidatePath(`/admin/projects/${projectId}`)
  return { ok: true, message: 'Comment posted.' }
}

export async function submitSupportRequest(_: ActionState, f: FormData): Promise<ActionState> {
  const user = await requireUser()
  const subject = s(f, 'subject')
  const projectId = s(f, 'project_id') || null
  const message = s(f, 'message')
  if (!subject || !message) {
    return { ok: false, error: 'Subject and message are required.' }
  }

  const db = admin()
  await logActivity({
    entityType: 'client',
    entityId: user.id,
    clientId: user.id,
    projectId,
    activityType: 'note',
    title: `Support request: ${subject}`,
    body: message,
    actor: user,
  })

  const tomorrow = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10)
  await db.from('reminders').insert({
    title: `Support: ${subject} (${user.name || user.email})`,
    due_date: tomorrow,
    entity_type: 'client',
    entity_id: user.id,
    client_id: user.id,
  })

  const { data: settings } = await db
    .from('agency_settings')
    .select('email')
    .eq('id', 1)
    .single()

  if (settings?.email) {
    await sendEmail({
      to: settings.email,
      subject: `[XyvorA Support] ${subject}`,
      html: `<p><strong>From:</strong> ${user.name || user.email} (${user.email})</p><p>${message.replace(/\n/g, '<br/>')}</p>`,
    })
  }

  revalidatePath('/dashboard')
  revalidatePath(`/admin/clients/${user.id}`)
  revalidatePath('/admin')
  return { ok: true, message: 'Support request submitted. Our team has been notified.' }
}

export async function updateOwnProfile(_: ActionState, f: FormData): Promise<ActionState> {
  const user = await requireUser()
  const name = s(f, 'name')
  const company = s(f, 'company')
  const phone = s(f, 'phone')
  const gstNumber = s(f, 'gst_number')
  const website = normalizeUrl(s(f, 'website'))
  const industry = s(f, 'industry')
  const address = s(f, 'address')

  if (!name) return { ok: false, error: 'Your full name is required.' }

  const db = admin()
  const { error: pErr } = await db.from('profiles').update({ name }).eq('id', user.id)
  if (pErr) return { ok: false, error: pErr.message }

  // Preserve existing metadata fields (like avatar_path and admin_note)
  const { data: existingAuth } = await db.auth.admin.getUserById(user.id)
  const prevMeta = (existingAuth?.user?.user_metadata ?? {}) as Record<string, unknown>

  const { error: uErr } = await db.auth.admin.updateUserById(user.id, {
    user_metadata: {
      ...prevMeta,
      name,
      company,
      phone,
      gst_number: gstNumber,
      website,
      industry,
      address,
    },
  })
  if (uErr) return { ok: false, error: uErr.message }

  // Sync to client_details table if migration has been run
  await db
    .from('client_details')
    .upsert({
      client_id: user.id,
      company: company || null,
      phone: phone || null,
      gst_number: gstNumber || null,
      website: website || null,
      industry: industry || null,
      address: address || null,
      updated_at: new Date().toISOString(),
    })
    .then(() => undefined, () => undefined)

  await logActivity({
    entityType: 'client',
    entityId: user.id,
    clientId: user.id,
    activityType: 'note',
    title: `${name} updated their profile details`,
    actor: user,
  })

  revalidatePath('/dashboard')
  revalidatePath(`/admin/clients/${user.id}`)
  revalidatePath('/admin/clients')
  return { ok: true, message: 'Your profile has been saved.' }
}
