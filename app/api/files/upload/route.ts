import { NextResponse, type NextRequest } from 'next/server'
import { admin, isStaffRole, me } from '../../../../lib/sb'
import { uploadPrivateFile } from '../../../../lib/integrations/storage'
import { logActivity } from '../../../../lib/audit'

export async function POST(req: NextRequest) {
  const user = await me()
  if (!user || !isStaffRole(user.role)) {
    return NextResponse.json({ error: 'Staff access required' }, { status: 403 })
  }

  const form = await req.formData()
  const file = form.get('file') as File | null
  const projectId = String(form.get('project_id') ?? '').trim() || null
  let clientId = String(form.get('client_id') ?? '').trim() || null
  const category = String(form.get('category') ?? 'deliverable').trim()

  if (!file || file.size === 0) {
    return NextResponse.json({ error: 'No file selected' }, { status: 400 })
  }
  if (file.size > 25 * 1024 * 1024) {
    return NextResponse.json({ error: 'File exceeds 25 MB limit' }, { status: 400 })
  }

  const db = admin()
  if (projectId && !clientId) {
    const { data: proj } = await db
      .from('projects')
      .select('client_id')
      .eq('id', projectId)
      .single()
    clientId = proj?.client_id ?? null
  }
  if (!clientId) {
    return NextResponse.json({ error: 'Client or project id required' }, { status: 400 })
  }

  if (user.role === 'member' && projectId) {
    const { data: mem } = await db
      .from('project_members')
      .select('id')
      .eq('project_id', projectId)
      .eq('user_id', user.id)
      .single()
    if (!mem) return NextResponse.json({ error: 'Not assigned to this project' }, { status: 403 })
  }

  const buf = Buffer.from(await file.arrayBuffer())
  const uploaded = await uploadPrivateFile({
    clientId,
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
      client_id: clientId,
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
    entityId: projectId || clientId,
    clientId,
    projectId,
    activityType: 'audit',
    title: `Uploaded file: ${file.name}`,
    actor: user,
  })

  return NextResponse.json({ ok: true, file: row })
}
