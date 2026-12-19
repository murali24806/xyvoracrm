import { NextResponse, type NextRequest } from 'next/server'
import { admin, me } from '../../../lib/sb'

export const dynamic = 'force-dynamic'

export async function GET() {
  const user = await me()
  if (!user) return NextResponse.json({ items: [], unread: 0 })

  const { data } = await admin()
    .from('notifications')
    .select('*')
    .eq('user_id', user.id)
    .order('created_at', { ascending: false })
    .limit(20)

  const items = data ?? []
  const unread = items.filter(i => !i.is_read).length
  return NextResponse.json({ items, unread })
}

export async function POST(req: NextRequest) {
  const user = await me()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const body = (await req.json().catch(() => ({}))) as { id?: string; all?: boolean }
  const db = admin()

  if (body.all) {
    await db.from('notifications').update({ is_read: true }).eq('user_id', user.id)
  } else if (body.id) {
    await db
      .from('notifications')
      .update({ is_read: true })
      .eq('id', body.id)
      .eq('user_id', user.id)
  }

  return NextResponse.json({ ok: true })
}
