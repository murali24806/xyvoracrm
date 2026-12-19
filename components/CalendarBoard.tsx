'use client'
import Link from 'next/link'
import { useActionState, useMemo, useState } from 'react'
import { createReminder } from '../lib/actions/leads'
import type { ActionState } from '../app/actions'
import { formatDate } from '../lib/format'

export type CalEvent = {
  date: string
  kind: 'Project' | 'Milestone' | 'Task' | 'Follow-up' | 'Renewal' | 'Invoice' | 'Lead'
  title: string
  href: string
}

const KIND_COLORS: Record<CalEvent['kind'], string> = {
  Project: '#1e3a5f',
  Milestone: '#305e8c',
  Task: '#0f766e',
  Invoice: '#dc2626',
  Lead: '#d97706',
  'Follow-up': '#7c3aed',
  Renewal: '#0284c7',
}

export default function CalendarBoard({
  events,
  canManage = false,
}: {
  events: CalEvent[]
  canManage?: boolean
}) {
  const now = new Date()
  const [year, setYear] = useState(now.getUTCFullYear())
  const [month, setMonth] = useState(now.getUTCMonth()) // 0-11
  const [showAdd, setShowAdd] = useState(false)
  const [state, act, pending] = useActionState<ActionState, FormData>(
    async (prev, fd) => {
      const res = await createReminder(prev, fd)
      if (res?.ok) {
        setShowAdd(false)
        setTimeout(() => window.location.reload(), 600)
      }
      return res
    },
    null
  )

  const todayStr = new Date().toISOString().slice(0, 10)
  const monthLabel = new Intl.DateTimeFormat('en-IN', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(year, month, 1)))

  const eventsByDate = useMemo(() => {
    const map = new Map<string, CalEvent[]>()
    for (const ev of events) {
      const key = String(ev.date).slice(0, 10)
      const list = map.get(key) ?? []
      list.push(ev)
      map.set(key, list)
    }
    return map
  }, [events])

  const cells = useMemo(() => {
    const firstDay = new Date(Date.UTC(year, month, 1))
    const startOffset = (firstDay.getUTCDay() + 6) % 7 // Monday = 0
    const daysInMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate()
    const arr: ({ day: number; iso: string } | null)[] = []
    for (let i = 0; i < startOffset; i++) arr.push(null)
    for (let d = 1; d <= daysInMonth; d++) {
      const iso = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`
      arr.push({ day: d, iso })
    }
    return arr
  }, [year, month])

  function prevMonth() {
    if (month === 0) {
      setMonth(11)
      setYear(y => y - 1)
    } else setMonth(m => m - 1)
  }

  function nextMonth() {
    if (month === 11) {
      setMonth(0)
      setYear(y => y + 1)
    } else setMonth(m => m + 1)
  }

  const sortedDates = Array.from(eventsByDate.keys()).sort()

  return (
    <div className="stack">
      <div className="page-head">
        <div>
          <h1>Team Calendar &amp; Deadlines</h1>
          <p className="muted">
            Unified view of invoices, project deadlines, milestones, tasks, lead follow-ups &amp; renewals ({events.length} total event{events.length === 1 ? '' : 's'}).
          </p>
        </div>
        {canManage ? (
          <button type="button" className="btn sm" onClick={() => setShowAdd(v => !v)}>
            {showAdd ? 'Close form' : '+ Add Reminder / Event'}
          </button>
        ) : (
          <span className="pill hold">View only</span>
        )}
      </div>

      {state?.ok && <p className="ok-text">{state.message}</p>}

      {canManage && showAdd && (
        <form action={act} className="card">
          <h2>Schedule Reminder / Call / Deadline</h2>
          <div className="grid two tight">
            <label>
              Title *
              <input name="title" placeholder="Follow-up call with TV Expert" required />
            </label>
            <label>
              Date *
              <input name="due_date" type="date" defaultValue={todayStr} required />
            </label>
            <label>
              Type
              <select name="entity_type" defaultValue="lead">
                <option value="lead">Lead Follow-up</option>
                <option value="client">Client Meeting / Call</option>
                <option value="project">Project Deadline</option>
                <option value="invoice">Invoice Follow-up</option>
              </select>
            </label>
          </div>
          {state?.error && <p className="err">{state.error}</p>}
          <button className="btn sm" disabled={pending}>
            {pending ? 'Saving...' : 'Save to Calendar'}
          </button>
        </form>
      )}

      <div className="card">
        <div className="row wrap-row">
          <h2>{monthLabel}</h2>
          <div className="row compact">
            <button type="button" className="ghost sm" onClick={prevMonth}>
              ← Prev
            </button>
            <button
              type="button"
              className="ghost sm"
              onClick={() => {
                setYear(now.getUTCFullYear())
                setMonth(now.getUTCMonth())
              }}
            >
              Today
            </button>
            <button type="button" className="ghost sm" onClick={nextMonth}>
              Next →
            </button>
          </div>
        </div>

        <div className="cal-grid">
          {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(d => (
            <div key={d} className="cal-weekday">{d}</div>
          ))}
          {cells.map((cell, idx) => {
            if (!cell) return <div key={`empty-${idx}`} className="cal-cell empty" />
            const dayEvents = eventsByDate.get(cell.iso) ?? []
            const isToday = cell.iso === todayStr
            return (
              <div key={cell.iso} className={isToday ? 'cal-cell today' : 'cal-cell'}>
                <span className="cal-day-num">{cell.day}</span>
                <div className="cal-events">
                  {dayEvents.map((ev, i) => (
                    <Link
                      key={i}
                      href={ev.href}
                      className="cal-event-pill"
                      style={{ background: KIND_COLORS[ev.kind] || '#305e8c' }}
                      title={`${ev.kind}: ${ev.title}`}
                    >
                      {ev.title}
                    </Link>
                  ))}
                </div>
              </div>
            )
          })}
        </div>
      </div>

      <div className="card">
        <h2>Upcoming Agenda</h2>
        {sortedDates.length === 0 ? (
          <p className="muted">
            {canManage ? (
              <>
                No scheduled dates yet — click <strong>+ Add Reminder / Event</strong> above, or set deadlines on projects, invoices, leads, or tasks.
              </>
            ) : (
              'No scheduled deadlines or events yet.'
            )}
          </p>
        ) : (
          <div className="stack-list">
            {sortedDates.map(date => (
              <div key={date} className="note-box">
                <strong>{formatDate(date)}</strong>
                <div className="stack-list">
                  {(eventsByDate.get(date) ?? []).map((ev, i) => (
                    <Link key={i} href={ev.href} className="attention-item">
                      <span>{ev.title}</span>
                      <span
                        className="pill"
                        style={{
                          background: KIND_COLORS[ev.kind],
                          borderColor: KIND_COLORS[ev.kind],
                          color: '#ffffff',
                        }}
                      >
                        {ev.kind}
                      </span>
                    </Link>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
