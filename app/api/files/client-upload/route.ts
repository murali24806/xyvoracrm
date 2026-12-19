import { NextResponse, type NextRequest } from 'next/server'
import { admin, me } from '../../../../lib/sb'
import { uploadPrivateFile } from '../../../../lib/integrations/storage'
import { logActivity } from '../../../../lib/audit'
import { notifyAdminsAndManagers } from '../../../../lib/notify'

export async function POST(req: NextRequest) {
  const user = await me()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const form = await req.formData()
  const file = form.get('file') as File | null
  const projectId = String(form.get('project_id') ?? '').trim() || null
  const category = String(form.get('category') ?? 'asset').trim()

  if (!file || file.size === 0) {
    return NextResponse.json({ error: 'Please select a file.' }, { status: 400 })
  }
  if (file.size > 25 * 1024 * 1024) {
    return NextResponse.json({ error: 'File exceeds 25 MB limit.' }, { status: 400 })
  }

  const db = admin()
  if (projectId) {
    const { data: proj } = await db
      .from('projects')
      .select('client_id')
      .eq('id', projectId)
      .single()
    if (!proj || proj.client_id !== user.id) {
      return NextResponse.json({ error: 'Forbidden project.' }, { status: 403 })
    }
  }

  const buf = Buffer.from(await file.arrayBuffer())
  const uploaded = await uploadPrivateFile({
    clientId: user.id,
    projectId,
    fileName: file.name,
    buffer: buf,
    contentType: file.type || 'application/octet-stream',
  })
  if (uploaded.error) {
    return NextResponse.json({ error: uploaded.error }, { status: 500 })
  }

  const { data: row, error } = await db
    .from('files')
    .insert({
      project_id: projectId,
      client_id: user.id,
      uploaded_by: user.id,
      file_name: file.name,
      storage_path: uploaded.path,
      mime_type: file.type || 'application/octet-stream',
      size_bytes: file.size,
      category,
    })
    .select('*')
    .single()
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  await logActivity({
    entityType: projectId ? 'project' : 'client',
    entityId: projectId || user.id,
    clientId: user.id,
    projectId,
    activityType: 'note',
    title: `Client uploaded file: ${file.name}`,
    actor: user,
  })

  await notifyAdminsAndManagers({
    title: `New file from ${user.name || user.email}`,
    body: file.name,
    link: projectId ? `/admin/projects/${projectId}` : `/admin/clients/${user.id}`,
  })

  return NextResponse.json({ ok: true, file: row })
}
