'use server'
import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { admin, me, server } from '../lib/sb'
import { parseSecret, serializeSecret } from '../lib/secrets'

export type ActionState = {
  ok?: boolean
  message?: string
  error?: string
  credentials?: { name: string; email: string; password: string }
} | null

const s = (f: FormData, k: string) => String(f.get(k) ?? '').trim()

function normalizeUrl(raw: string) {
  const val = raw.trim()
  if (!val) return ''
  if (/^https?:\/\//i.test(val)) return val
  if (/^javascript:/i.test(val)) return ''
  return `https://${val}`
}

async function onlyAdmin() {
  const u = await me()
  if (u?.role !== 'admin') throw new Error('Not allowed')
  return u
}

export async function login(_: string | null, f: FormData): Promise<string | null> {
  const email = s(f, 'email')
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
    .select('role')
    .eq('id', data.user.id)
    .single()
  redirect(p?.role === 'admin' ? '/admin' : '/dashboard')
}

export async function logout() {
  await (await server()).auth.signOut()
  redirect('/')
}

export async function addClient(_: ActionState, f: FormData): Promise<ActionState> {
  await onlyAdmin()
  const name = s(f, 'name')
  const email = s(f, 'email').toLowerCase()
  const password = s(f, 'password')
  const company = s(f, 'company')
  const phone = s(f, 'phone')
  const adminNote = s(f, 'admin_note')

  if (!name || !email || password.length < 8) {
    return { ok: false, error: 'Name, valid email, and an 8+ character password are required.' }
  }

  const db = admin()
  const { data, error } = await db.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { company, phone, admin_note: adminNote },
  })
  if (error || !data.user) {
    return { ok: false, error: error?.message ?? 'Could not create client account.' }
  }

  const { error: profileErr } = await db
    .from('profiles')
    .insert({ id: data.user.id, email, name, role: 'client' })
  if (profileErr) {
    await db.auth.admin.deleteUser(data.user.id)
    return { ok: false, error: profileErr.message }
  }

  revalidatePath('/admin')
  return {
    ok: true,
    message: `Client "${name}" created.`,
    credentials: { name, email, password },
  }
}

export async function updateClient(_: ActionState, f: FormData): Promise<ActionState> {
  await onlyAdmin()
  const id = s(f, 'id')
  const name = s(f, 'name')
  const company = s(f, 'company')
  const phone = s(f, 'phone')
  const adminNote = s(f, 'admin_note')
  if (!id || !name) return { ok: false, error: 'Client name is required.' }

  const db = admin()
  const { error: pErr } = await db.from('profiles').update({ name }).eq('id', id)
  if (pErr) return { ok: false, error: pErr.message }

  const { error: uErr } = await db.auth.admin.updateUserById(id, {
    user_metadata: { company, phone, admin_note: adminNote },
  })
  if (uErr) return { ok: false, error: uErr.message }

  revalidatePath('/admin')
  return { ok: true, message: `Updated details for ${name}.` }
}

export async function resetPassword(_: ActionState, f: FormData): Promise<ActionState> {
  await onlyAdmin()
  const id = s(f, 'id')
  const password = s(f, 'password')
  const name = s(f, 'name')
  const email = s(f, 'email')
  if (password.length < 8) {
    return { ok: false, error: 'New password must be at least 8 characters.' }
  }
  const { error } = await admin().auth.admin.updateUserById(id, { password })
  if (error) return { ok: false, error: error.message }

  revalidatePath('/admin')
  return {
    ok: true,
    message: `Password updated for ${name || email}.`,
    credentials: { name: name || 'Client', email, password },
  }
}

export async function toggleClientAccess(_: ActionState, f: FormData): Promise<ActionState> {
  const meAdmin = await onlyAdmin()
  const id = s(f, 'id')
  const nextState = s(f, 'next_state')
  if (!id || id === meAdmin.id) return { ok: false, error: 'Invalid client.' }

  const banDuration = nextState === 'suspend' ? '876000h' : 'none'
  const { error } = await admin().auth.admin.updateUserById(id, { ban_duration: banDuration })
  if (error) return { ok: false, error: error.message }

  revalidatePath('/admin')
  return {
    ok: true,
    message: nextState === 'suspend' ? 'Client login paused.' : 'Client login restored.',
  }
}

export async function deleteClient(_: ActionState, f: FormData): Promise<ActionState> {
  const meAdmin = await onlyAdmin()
  const id = s(f, 'id')
  if (!id || id === meAdmin.id) return { ok: false, error: 'Cannot delete this account.' }

  const { error } = await admin().auth.admin.deleteUser(id)
  if (error) return { ok: false, error: error.message }

  revalidatePath('/admin')
  return { ok: true, message: 'Client and assigned projects removed.' }
}

export async function addProject(_: ActionState, f: FormData): Promise<ActionState> {
  await onlyAdmin()
  const clientId = s(f, 'client_id')
  const title = s(f, 'title')
  const status = s(f, 'status') || 'Active'
  const progress = Math.min(100, Math.max(0, Number(s(f, 'progress')) || 0))
  const notes = s(f, 'notes')
  const rawUrl = s(f, 'url')
  const url = normalizeUrl(rawUrl)
  if (rawUrl && !url) {
    return { ok: false, error: 'Please enter a valid http:// or https:// prototype link.' }
  }
  const timerEnabled = f.get('timer_enabled') === 'on'
  const timerMinutes = Math.min(1440, Math.max(1, Number(s(f, 'timer_minutes')) || 15))

  if (!clientId || !title) {
    return { ok: false, error: 'Please select a client and enter a project title.' }
  }

  const db = admin()
  const { data: created, error } = await db
    .from('projects')
    .insert({ client_id: clientId, title, status, progress, notes: notes || null })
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

  revalidatePath('/admin')
  revalidatePath('/dashboard')
  return { ok: true, message: `Project "${title}" created.` }
}

export async function updateProject(_: ActionState, f: FormData): Promise<ActionState> {
  await onlyAdmin()
  const db = admin()
  const id = s(f, 'id')
  const title = s(f, 'title')
  const status = s(f, 'status')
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

  const { error } = await db
    .from('projects')
    .update({ title, status, progress, notes: notes || null })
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

  revalidatePath('/admin')
  revalidatePath('/dashboard')
  return { ok: true, message: `Saved "${title}".` }
}

export async function resetPrototypeTimer(_: ActionState, f: FormData): Promise<ActionState> {
  await onlyAdmin()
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

  revalidatePath('/admin')
  revalidatePath('/dashboard')
  return { ok: true, message: 'Prototype preview timer reset.' }
}

export async function deleteProject(_: ActionState, f: FormData): Promise<ActionState> {
  await onlyAdmin()
  const id = s(f, 'id')
  const { error } = await admin().from('projects').delete().eq('id', id)
  if (error) return { ok: false, error: error.message }

  revalidatePath('/admin')
  revalidatePath('/dashboard')
  return { ok: true, message: 'Project deleted.' }
}
