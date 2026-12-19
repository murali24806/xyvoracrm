import { admin } from './sb'

export async function notifyUsers({
  userIds,
  title,
  body,
  link,
}: {
  userIds: string[]
  title: string
  body?: string
  link?: string
}) {
  const unique = Array.from(new Set(userIds.filter(Boolean)))
  if (!unique.length) return
  try {
    await admin().from('notifications').insert(
      unique.map(uid => ({
        user_id: uid,
        title,
        body: body ?? null,
        link: link ?? null,
      }))
    )
  } catch {
    // Non-blocking if notifications table isn't migrated yet
  }
}

export async function notifyAdminsAndManagers({
  title,
  body,
  link,
}: {
  title: string
  body?: string
  link?: string
}) {
  try {
    const { data } = await admin()
      .from('profiles')
      .select('id')
      .in('role', ['admin', 'manager'])
    const ids = (data ?? []).map(r => r.id as string)
    await notifyUsers({ userIds: ids, title, body, link })
  } catch {}
}

export async function notifyAdmins({
  title,
  body,
  link,
}: {
  title: string
  body?: string
  link?: string
}) {
  try {
    const { data } = await admin()
      .from('profiles')
      .select('id')
      .eq('role', 'admin')
    const ids = (data ?? []).map(r => r.id as string)
    await notifyUsers({ userIds: ids, title, body, link })
  } catch {}
}
