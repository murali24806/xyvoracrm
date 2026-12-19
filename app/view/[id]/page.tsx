import { notFound, redirect } from 'next/navigation'
import { admin, me } from '../../../lib/sb'
import { getTimerStatus, parseSecret, serializeSecret } from '../../../lib/secrets'

export const dynamic = 'force-dynamic'

function safeEmbedUrl(raw: string): string | null {
  let target = raw.trim()
  if (!/^https?:\/\//i.test(target)) return null
  if (/^https?:\/\/(www\.)?figma\.com\//i.test(target) && !/figma\.com\/embed/i.test(target)) {
    target = 'https://www.figma.com/embed?embed_host=xyvora&url=' + encodeURIComponent(target)
  }
  return target
}

export default async function View({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const u = await me()
  if (!u) redirect('/')

  const db = admin()
  const { data: p } = await db.from('projects').select('client_id').eq('id', id).single()
  if (!p || (u.role !== 'admin' && p.client_id !== u.id)) notFound()

  const { data: s } = await db
    .from('project_secrets')
    .select('prototype_url')
    .eq('project_id', id)
    .single()

  const sec = parseSecret(s?.prototype_url)
  const src = sec.url ? safeEmbedUrl(sec.url) : null
  if (!src) notFound()

  if (u.role !== 'admin' && sec.timerEnabled) {
    const status = getTimerStatus(sec)
    if (status.expired) {
      return (
        <main
          style={{
            position: 'fixed',
            inset: 0,
            width: '100%',
            height: '100dvh',
            display: 'grid',
            placeItems: 'center',
            background: '#f1f5fa',
            color: '#0f2137',
            padding: '1.25rem',
            textAlign: 'center',
            fontFamily: '"Segoe UI", system-ui, sans-serif',
          }}
        >
          <div
            style={{
              width: '100%',
              maxWidth: 420,
              background: '#ffffff',
              border: '1px solid #d7e2ef',
              borderRadius: 14,
              padding: '1.5rem',
              boxShadow: '0 8px 24px rgba(30, 58, 95, 0.08)',
            }}
          >
            <h1 style={{ fontSize: '1.2rem', margin: '0 0 0.5rem', color: '#1e3a5f' }}>Prototype Preview Expired</h1>
            <p style={{ color: '#516b89', margin: 0, fontSize: '0.95rem', lineHeight: 1.5 }}>
              Your {sec.timerMinutes}-minute preview window has ended. Please contact XyvorA if you need extended access.
            </p>
          </div>
        </main>
      )
    }

    if (!sec.timerStartedAt) {
      const updated = serializeSecret({ ...sec, timerStartedAt: new Date().toISOString() })
      await db.from('project_secrets').upsert({ project_id: id, prototype_url: updated })
    }
  }

  return (
    <iframe
      src={src}
      title="Prototype preview"
      allowFullScreen
      referrerPolicy="no-referrer"
      sandbox="allow-scripts allow-same-origin allow-forms allow-presentation"
      style={{
        position: 'fixed',
        inset: 0,
        width: '100%',
        height: '100%',
        border: 0,
        background: '#ffffff',
      }}
    />
  )
}
