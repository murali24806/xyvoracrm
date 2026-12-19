import { NextResponse, type NextRequest } from 'next/server'
import { admin, isManagerOrAdmin, me } from '../../../../../lib/sb'
import { createSignedDownloadUrl } from '../../../../../lib/integrations/storage'

export const dynamic = 'force-dynamic'

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await me()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { id } = await params
  const db = admin()
  const { data: file } = await db.from('files').select('*').eq('id', id).single()
  if (!file) return NextResponse.json({ error: 'File not found' }, { status: 404 })

  let allowed = isManagerOrAdmin(user.role) || file.client_id === user.id
  if (!allowed && user.role === 'member' && file.project_id) {
    const { data: mem } = await db
      .from('project_members')
      .select('id')
      .eq('project_id', file.project_id)
      .eq('user_id', user.id)
      .single()
    allowed = Boolean(mem)
  }
  if (!allowed) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

  const signed = await createSignedDownloadUrl(file.storage_path, 120)
  if (!signed) return NextResponse.json({ error: 'Could not generate download URL' }, { status: 500 })

  return NextResponse.redirect(signed)
}
