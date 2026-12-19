import { NextResponse, type NextRequest } from 'next/server'
import { admin, isManagerOrAdmin, me } from '../../../../lib/sb'
import { createSignedDownloadUrl, uploadPrivateFile } from '../../../../lib/integrations/storage'

export const dynamic = 'force-dynamic'

const ALLOWED_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif'])
const MAX_BYTES = 2 * 1024 * 1024 // 2 MB

export async function GET(req: NextRequest) {
  const user = await me()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const requestedUid = new URL(req.url).searchParams.get('uid') || user.id
  if (requestedUid !== user.id && !isManagerOrAdmin(user.role)) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  const { data: target } = await admin().auth.admin.getUserById(requestedUid)
  const meta = (target?.user?.user_metadata ?? {}) as Record<string, unknown>
  const avatarPath = typeof meta.avatar_path === 'string' ? meta.avatar_path : ''
  if (!avatarPath) {
    return NextResponse.json({ error: 'No avatar' }, { status: 404 })
  }

  const signed = await createSignedDownloadUrl(avatarPath, 300)
  if (!signed) {
    return NextResponse.json({ error: 'Avatar unavailable' }, { status: 404 })
  }

  return NextResponse.redirect(signed)
}

export async function POST(req: NextRequest) {
  const user = await me()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const form = await req.formData()
  const file = form.get('avatar') as File | null
  if (!file || file.size === 0) {
    return NextResponse.json({ error: 'Please select an image file.' }, { status: 400 })
  }
  if (!ALLOWED_TYPES.has(file.type)) {
    return NextResponse.json({ error: 'Only PNG, JPG, WebP, or GIF images are allowed.' }, { status: 400 })
  }
  if (file.size > MAX_BYTES) {
    return NextResponse.json({ error: 'Profile photo must be 2 MB or smaller.' }, { status: 400 })
  }

  const buf = Buffer.from(await file.arrayBuffer())
  const uploaded = await uploadPrivateFile({
    clientId: user.id,
    projectId: 'avatar',
    fileName: file.name,
    buffer: buf,
    contentType: file.type,
  })
  if (uploaded.error) {
    return NextResponse.json({ error: uploaded.error }, { status: 500 })
  }

  const db = admin()
  const { data: existing } = await db.auth.admin.getUserById(user.id)
  const prevMeta = (existing?.user?.user_metadata ?? {}) as Record<string, unknown>

  const { error: uErr } = await db.auth.admin.updateUserById(user.id, {
    user_metadata: {
      ...prevMeta,
      avatar_path: uploaded.path,
      avatar_updated_at: Date.now(),
    },
  })
  if (uErr) {
    return NextResponse.json({ error: uErr.message }, { status: 500 })
  }

  return NextResponse.json({
    ok: true,
    avatarUrl: `/api/profile/avatar?uid=${encodeURIComponent(user.id)}&t=${Date.now()}`,
  })
}
