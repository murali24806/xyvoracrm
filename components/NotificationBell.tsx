'use client'
import Link from 'next/link'
import { useEffect, useState } from 'react'
import { formatDateTime } from '../lib/format'

type NotifItem = {
  id: string
  title: string
  body: string | null
  link: string | null
  is_read: boolean
  created_at: string
}

export default function NotificationBell() {
  const [open, setOpen] = useState(false)
  const [items, setItems] = useState<NotifItem[]>([])
  const [unread, setUnread] = useState(0)

  async function load() {
    try {
      const res = await fetch('/api/notifications')
      if (!res.ok) return
      const data = (await res.json()) as { items?: NotifItem[]; unread?: number }
      setItems(data.items ?? [])
      setUnread(data.unread ?? 0)
    } catch {}
  }

  useEffect(() => {
    load()
    const id = setInterval(load, 45_000)
    return () => clearInterval(id)
  }, [])

  async function markAllRead() {
    await fetch('/api/notifications', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ all: true }),
    })
    setItems(prev => prev.map(i => ({ ...i, is_read: true })))
    setUnread(0)
  }

  return (
    <div className="notif-wrap">
      <button
        type="button"
        className="ghost sm notif-btn"
        onClick={() => setOpen(v => !v)}
        aria-label="Notifications"
      >
        Alerts{unread > 0 ? ` (${unread})` : ''}
      </button>

      {open && (
        <div className="notif-dropdown">
          <div className="row notif-head">
            <strong>Notifications</strong>
            {unread > 0 && (
              <button type="button" className="ghost xs" onClick={markAllRead}>
                Mark all read
              </button>
            )}
          </div>
          {items.length === 0 ? (
            <p className="muted notif-empty">You&apos;re all caught up.</p>
          ) : (
            <div className="notif-list">
              {items.map(n => (
                <Link
                  key={n.id}
                  href={n.link || '/admin'}
                  className={n.is_read ? 'notif-item' : 'notif-item unread'}
                  onClick={async () => {
                    setOpen(false)
                    if (!n.is_read) {
                      await fetch('/api/notifications', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ id: n.id }),
                      })
                      setUnread(u => Math.max(0, u - 1))
                    }
                  }}
                >
                  <strong>{n.title}</strong>
                  {n.body && <small className="muted">{n.body}</small>}
                  <small className="muted">{formatDateTime(n.created_at)}</small>
                </Link>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
