import { admin } from '../sb'

export const FILES_BUCKET = 'client-files'

export async function ensurePrivateBucket() {
  const db = admin()
  const { data } = await db.storage.getBucket(FILES_BUCKET)
  if (!data) {
    await db.storage.createBucket(FILES_BUCKET, {
      public: false,
      fileSizeLimit: 25 * 1024 * 1024, // 25 MB
    })
  }
}

export async function uploadPrivateFile({
  clientId,
  projectId,
  fileName,
  buffer,
  contentType,
}: {
  clientId: string
  projectId?: string | null
  fileName: string
  buffer: Buffer
  contentType: string
}): Promise<{ path: string; error?: string }> {
  await ensurePrivateBucket()
  const cleanName = fileName.replace(/[^a-zA-Z0-9._-]/g, '_')
  const folder = projectId ? `${clientId}/${projectId}` : `${clientId}/general`
  const storagePath = `${folder}/${Date.now()}-${cleanName}`

  const { error } = await admin().storage.from(FILES_BUCKET).upload(storagePath, buffer, {
    contentType: contentType || 'application/octet-stream',
    upsert: false,
  })
  if (error) return { path: '', error: error.message }
  return { path: storagePath }
}

export async function createSignedDownloadUrl(storagePath: string, expiresInSeconds = 120): Promise<string | null> {
  const { data, error } = await admin()
    .storage.from(FILES_BUCKET)
    .createSignedUrl(storagePath, expiresInSeconds)
  if (error || !data?.signedUrl) return null
  return data.signedUrl
}

export async function deletePrivateFile(storagePath: string) {
  await admin().storage.from(FILES_BUCKET).remove([storagePath])
}
