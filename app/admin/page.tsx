import { redirect } from 'next/navigation'
import { admin, me } from '../../lib/sb'
import { getTimerStatus, parseSecret } from '../../lib/secrets'
import AdminCRM, { type CRMClient, type CRMProject } from '../../components/AdminCRM'

export const dynamic = 'force-dynamic'

export default async function Admin() {
  const u = await me()
  if (!u) redirect('/')
  if (u.role !== 'admin') redirect('/dashboard')

  const db = admin()
  const [{ data: profileRows }, { data: projectRows }, { data: secretRows }, { data: authData }] =
    await Promise.all([
      db.from('profiles').select('id,name,email').eq('role', 'client').order('name'),
      db.from('projects').select('*').order('created_at', { ascending: false }),
      db.from('project_secrets').select('project_id,prototype_url'),
      db.auth.admin.listUsers({ page: 1, perPage: 1000 }),
    ])

  const authMap = new Map((authData?.users ?? []).map(usr => [usr.id, usr]))
  const secretMap = new Map(
    (secretRows ?? []).map(sec => [
      sec.project_id as string,
      parseSecret(sec.prototype_url as string | null),
    ])
  )

  const clients: CRMClient[] = (profileRows ?? []).map(c => {
    const authUser = authMap.get(c.id)
    const meta = (authUser?.user_metadata ?? {}) as Record<string, unknown>
    const bannedUntil = (authUser as { banned_until?: string | null } | undefined)?.banned_until
    return {
      id: c.id,
      name: c.name ?? 'Client',
      email: c.email ?? authUser?.email ?? '',
      company: typeof meta.company === 'string' ? meta.company : '',
      phone: typeof meta.phone === 'string' ? meta.phone : '',
      adminNote: typeof meta.admin_note === 'string' ? meta.admin_note : '',
      lastSignInAt: authUser?.last_sign_in_at ?? null,
      createdAt: authUser?.created_at ?? null,
      isBanned: Boolean(bannedUntil && new Date(bannedUntil).getTime() > Date.now()),
    }
  })

  const now = Date.now()
  const projects: CRMProject[] = (projectRows ?? []).map(p => {
    const sec = secretMap.get(p.id) ?? parseSecret(null)
    const timer = getTimerStatus(sec, now)
    return {
      id: p.id,
      client_id: p.client_id,
      title: p.title,
      status: p.status ?? 'Active',
      progress: Number(p.progress ?? 0),
      notes: p.notes ?? '',
      prototypeUrl: sec.url,
      timerEnabled: sec.timerEnabled,
      timerMinutes: sec.timerMinutes,
      timerStartedAt: sec.timerStartedAt,
      timerExpired: timer.expired,
      timerRemainingMinutes: timer.remainingMs !== null ? Math.ceil(timer.remainingMs / 60_000) : null,
      created_at: p.created_at,
    }
  })

  return <AdminCRM adminEmail={u.email} clients={clients} projects={projects} />
}
