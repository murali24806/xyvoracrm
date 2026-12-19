'use client'
import Link from 'next/link'
import { useState } from 'react'
import { toggleReminder } from '../lib/actions/leads'

export type ReminderItem = {
  id: string
  title: string
  dueDate: string
  completed: boolean
  entityType: string
}

export function QuickActionBar({
  canManageLeadsClients,
  canManageInvoices,
}: {
  canManageLeadsClients: boolean
  canManageInvoices: boolean
}) {
  return (
    <div className="row compact wrap-row">
      {canManageLeadsClients && (
        <>
          <Link href="/admin/leads?new=1" className="btn sm">
            + Add lead
          </Link>
          <Link href="/admin/clients?new=1" className="ghost sm">
            + Add client
          </Link>
        </>
      )}
      {canManageInvoices && (
        <Link href="/admin/invoices?new=1" className="ghost sm">
          + Create invoice
        </Link>
      )}
    </div>
  )
}

export function RemindersList({ items }: { items: ReminderItem[] }) {
  const [list, setList] = useState(items)

  async function onToggle(id: string, next: boolean) {
    setList(prev => prev.map(r => (r.id === id ? { ...r, completed: next } : r)))
    await toggleReminder(id, next)
  }

  if (list.length === 0) {
    return <p className="muted">No pending follow-ups.</p>
  }

  return (
    <div className="stack-list">
      {list.map(item => (
        <label key={item.id} className="reminder-row">
          <input
            type="checkbox"
            checked={item.completed}
            onChange={e => onToggle(item.id, e.target.checked)}
          />
          <span className={item.completed ? 'strike' : ''}>{item.title}</span>
          <span className="tag">{item.dueDate}</span>
        </label>
      ))}
    </div>
  )
}
