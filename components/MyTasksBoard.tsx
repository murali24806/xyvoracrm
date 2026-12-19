'use client'
import Link from 'next/link'
import { useActionState, useState } from 'react'
import {
  addQuickTodo,
  addTask,
  deleteQuickTodo,
  deleteTask,
  toggleQuickTodo,
  updateTaskStatus,
} from '../lib/actions/projects'
import { updateTaskChecklist } from '../lib/actions/tiers'
import type { ActionState } from '../app/actions'
import { formatDate } from '../lib/format'

export type MyTaskItem = {
  id: string
  project_id: string
  projectTitle: string
  title: string
  priority: string
  status: string
  due_date: string
  assigneeName: string
  estimated_hours: number
  checklist: { text: string; done: boolean }[]
}

export type QuickTodoItem = {
  id: string
  title: string
  due_date: string
  completed: boolean
  assigneeName: string
}

const COLS = [
  { key: 'todo', label: 'To Do', color: '#64748b' },
  { key: 'in_progress', label: 'In Progress', color: '#305e8c' },
  { key: 'review', label: 'Review', color: '#d97706' },
  { key: 'done', label: 'Done', color: '#16a34a' },
] as const

export default function MyTasksBoard({
  initialTasks,
  initialTodos,
  projects,
  staff,
  currentUserId,
  canManageTasks,
}: {
  initialTasks: MyTaskItem[]
  initialTodos: QuickTodoItem[]
  projects: { id: string; title: string }[]
  staff: { id: string; name: string }[]
  currentUserId: string
  canManageTasks: boolean
}) {
  const [tasks, setTasks] = useState(initialTasks)
  const [todos, setTodos] = useState(initialTodos)
  const [view, setView] = useState<'kanban' | 'list'>('kanban')
  const [priority, setPriority] = useState('All')
  const [showAdd, setShowAdd] = useState(false)
  const today = new Date().toISOString().slice(0, 10)

  const [addState, addAct, addPending] = useActionState<ActionState, FormData>(
    async (prev, fd) => {
      const res = await addTask(prev, fd)
      if (res?.ok) {
        setShowAdd(false)
        window.location.reload()
      }
      return res
    },
    null
  )

  const [todoState, todoAct, todoPending] = useActionState<ActionState, FormData>(
    async (prev, fd) => {
      const res = await addQuickTodo(prev, fd)
      if (res?.ok) {
        window.location.reload()
      }
      return res
    },
    null
  )

  async function toggleTodo(id: string, next: boolean) {
    setTodos(prev => prev.map(t => (t.id === id ? { ...t, completed: next } : t)))
    await toggleQuickTodo(id, next)
  }

  async function removeTodo(id: string) {
    setTodos(prev => prev.filter(t => t.id !== id))
    await deleteQuickTodo(id)
  }

  const filtered = tasks.filter(t => priority === 'All' || t.priority === priority.toLowerCase())

  async function setStatus(id: string, next: string) {
    setTasks(prev => prev.map(t => (t.id === id ? { ...t, status: next } : t)))
    await updateTaskStatus(id, next)
  }

  async function removeTask(id: string) {
    setTasks(prev => prev.filter(t => t.id !== id))
    await deleteTask(id)
  }

  async function toggleCheck(taskId: string, idx: number) {
    const target = tasks.find(t => t.id === taskId)
    if (!target) return
    const nextList = target.checklist.map((item, i) =>
      i === idx ? { ...item, done: !item.done } : item
    )
    setTasks(prev => prev.map(t => (t.id === taskId ? { ...t, checklist: nextList } : t)))
    await updateTaskChecklist(taskId, nextList)
  }

  return (
    <div>
      <div className="page-head">
        <div>
          <h1>My Tasks</h1>
          <p className="muted">All assigned tasks across projects with priority, due dates &amp; checklists.</p>
        </div>
        <div className="row compact wrap-row">
          <div className="chips">
            {['All', 'Urgent', 'High', 'Medium', 'Low'].map(p => (
              <button
                key={p}
                type="button"
                className={priority === p ? 'chip active' : 'chip'}
                onClick={() => setPriority(p)}
              >
                {p}
              </button>
            ))}
          </div>
          <div className="view-switch">
            <button type="button" className={view === 'kanban' ? 'switch-btn active' : 'switch-btn'} onClick={() => setView('kanban')}>
              Kanban
            </button>
            <button type="button" className={view === 'list' ? 'switch-btn active' : 'switch-btn'} onClick={() => setView('list')}>
              List
            </button>
          </div>
          {canManageTasks && (
            <button type="button" className="btn sm" onClick={() => setShowAdd(v => !v)}>
              {showAdd ? 'Close' : '+ Add task'}
            </button>
          )}
        </div>
      </div>

      <div className="card">
        <div className="row wrap-row">
          <div>
            <h2>Must-Do Work (Quick To-Do List)</h2>
            <small className="muted">
              Daily must-do items &amp; reminders (no project required).
            </small>
          </div>
          <span className="tag">
            {todos.filter(t => !t.completed).length} pending
          </span>
        </div>

        {canManageTasks && (
          <form action={todoAct} className="row wrap-row compact">
            <input
              name="title"
              placeholder="e.g. Call client for logo approval, renew domain..."
              className="grow"
              required
            />
            <input
              name="due_date"
              type="date"
              defaultValue={today}
              style={{ width: 'auto', minWidth: 150 }}
            />
            <select
              name="assigned_to"
              defaultValue={currentUserId}
              style={{ width: 'auto', minWidth: 155 }}
            >
              <option value="">Anyone</option>
              {staff.map(s => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
            <button className="btn sm" disabled={todoPending}>
              {todoPending ? 'Adding...' : '+ Add must-do'}
            </button>
          </form>
        )}
        {todoState?.error && <p className="err">{todoState.error}</p>}

        <div className="stack-list">
          {todos.map(item => (
            <div key={item.id} className="attention-item">
              <label className="check-label" style={{ flex: 1 }}>
                <input
                  type="checkbox"
                  checked={item.completed}
                  onChange={e => toggleTodo(item.id, e.target.checked)}
                />
                <span className={item.completed ? 'strike muted' : ''}>
                  <strong>{item.title}</strong>
                  <small className="muted">
                    {' '}
                    • {item.assigneeName || 'Team'}
                    {item.due_date ? ` • Due ${formatDate(item.due_date)}` : ''}
                  </small>
                </span>
              </label>
              {canManageTasks && (
                <button
                  type="button"
                  className="ghost sm danger-text"
                  onClick={() => removeTodo(item.id)}
                >
                  Delete
                </button>
              )}
            </div>
          ))}
          {todos.length === 0 && (
            <p className="muted small-note">No must-do work added yet.</p>
          )}
        </div>
      </div>

      {canManageTasks && showAdd && (
        <form action={addAct} className="card">
          <h2>Add new task</h2>
          {projects.length === 0 ? (
            <p className="muted">
              No projects available yet. Create a project in{' '}
              <Link href="/admin/projects">Projects</Link> first.
            </p>
          ) : (
            <>
              <div className="grid two tight">
                <label>
                  Task title *
                  <input name="title" placeholder="Design homepage hero section" required />
                </label>
                <label>
                  Project *
                  <select name="project_id" defaultValue={projects[0]?.id} required>
                    {projects.map(p => (
                      <option key={p.id} value={p.id}>{p.title}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Assign to
                  <select name="assignee_id" defaultValue={currentUserId}>
                    <option value="">Unassigned</option>
                    {staff.map(s => (
                      <option key={s.id} value={s.id}>{s.name}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Priority
                  <select name="priority" defaultValue="medium">
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                    <option value="urgent">Urgent</option>
                  </select>
                </label>
                <label>
                  Due date
                  <input name="due_date" type="date" />
                </label>
              </div>
              {addState?.error && <p className="err">{addState.error}</p>}
              <button className="btn sm" disabled={addPending}>
                {addPending ? 'Adding...' : 'Save task'}
              </button>
            </>
          )}
        </form>
      )}

      {view === 'kanban' ? (
        <div className="kanban-board four-col">
          {COLS.map(col => {
            const colTasks = filtered.filter(t => t.status === col.key)
            return (
              <div key={col.key} className="kanban-col">
                <div className="kanban-head">
                  <div className="row compact">
                    <span className="stage-dot" style={{ background: col.color }} />
                    <strong>{col.label}</strong>
                    <span className="tag">{colTasks.length}</span>
                  </div>
                </div>
                <div className="kanban-cards">
                  {colTasks.map(t => {
                    const isOverdue = t.status !== 'done' && t.due_date && t.due_date < today
                    return (
                      <div key={t.id} className="kanban-card">
                        <div className="row">
                          <strong className={t.status === 'done' ? 'strike' : ''}>{t.title}</strong>
                          <span className={t.priority === 'urgent' || t.priority === 'high' ? 'pill danger-pill' : 'tag'}>
                            {t.priority}
                          </span>
                        </div>
                        <Link href={`/admin/projects/${t.project_id}`} className="muted">
                          {t.projectTitle}
                        </Link>
                        {t.due_date && (
                          <small className={isOverdue ? 'err' : 'muted'}>
                            Due {formatDate(t.due_date)}{isOverdue ? ' (Overdue)' : ''}
                          </small>
                        )}
                        {t.estimated_hours > 0 && (
                          <small className="muted">Est. {t.estimated_hours}h</small>
                        )}
                        {t.checklist.length > 0 && (
                          <div className="stack-list">
                            {t.checklist.map((c, idx) => (
                              <label key={idx} className="check-label">
                                <input
                                  type="checkbox"
                                  checked={c.done}
                                  onChange={() => toggleCheck(t.id, idx)}
                                />
                                <span className={c.done ? 'strike muted' : ''}>{c.text}</span>
                              </label>
                            ))}
                          </div>
                        )}
                        <div className="row compact">
                          <select value={t.status} onChange={e => setStatus(t.id, e.target.value)}>
                            {COLS.map(c => (
                              <option key={c.key} value={c.key}>
                                {c.label}
                              </option>
                            ))}
                          </select>
                          {canManageTasks && (
                            <button
                              type="button"
                              className="ghost sm danger-text"
                              onClick={() => removeTask(t.id)}
                              aria-label="Delete task"
                            >
                              Delete
                            </button>
                          )}
                        </div>
                      </div>
                    )
                  })}
                  {colTasks.length === 0 && <p className="muted small-note">No tasks</p>}
                </div>
              </div>
            )
          })}
        </div>
      ) : (
        <div className="card table-card">
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Task</th>
                  <th>Project</th>
                  <th>Priority</th>
                  <th>Assignee</th>
                  <th>Due</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map(t => (
                  <tr key={t.id}>
                    <td><strong>{t.title}</strong></td>
                    <td><Link href={`/admin/projects/${t.project_id}`}>{t.projectTitle}</Link></td>
                    <td><span className="tag">{t.priority}</span></td>
                    <td>{t.assigneeName || '—'}</td>
                    <td>{formatDate(t.due_date)}</td>
                    <td>
                      <select value={t.status} onChange={e => setStatus(t.id, e.target.value)}>
                        {COLS.map(c => <option key={c.key} value={c.key}>{c.label}</option>)}
                      </select>
                    </td>
                  </tr>
                ))}
                {filtered.length === 0 && (
                  <tr><td colSpan={6} className="muted">No tasks found.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  )
}
