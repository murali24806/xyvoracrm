'use server'
import { revalidatePath } from 'next/cache'
import { admin, requireManagerOrAdmin, requireStaff } from '../sb'
import { logActivity } from '../audit'
import { recalculateProjectProgressFromMilestones } from '../invoices'
import { deletePrivateFile } from '../integrations/storage'
import type { ActionState } from '../../app/actions'

const s = (f: FormData, k: string) => String(f.get(k) ?? '').trim()

async function ensureMemberHasProject(userId: string, role: string, projectId: string) {
  if (role === 'admin' || role === 'manager') return true
  const { data } = await admin()
    .from('project_members')
    .select('id')
    .eq('project_id', projectId)
    .eq('user_id', userId)
    .single()
  return Boolean(data)
}

export async function addMilestone(_: ActionState, f: FormData): Promise<ActionState> {
  const actor = await requireStaff()
  const projectId = s(f, 'project_id')
  const title = s(f, 'title')
  const description = s(f, 'description')
  const dueDate = s(f, 'due_date') || null
  const amount = Math.max(0, Number(s(f, 'amount')) || 0)
  const status = s(f, 'status') || 'pending'

  if (!projectId || !title) return { ok: false, error: 'Milestone title is required.' }
  if (!(await ensureMemberHasProject(actor.id, actor.role, projectId))) {
    return { ok: false, error: 'Not assigned to this project.' }
  }

  const db = admin()
  const { data: existing } = await db
    .from('milestones')
    .select('position')
    .eq('project_id', projectId)
    .order('position', { ascending: false })
    .limit(1)

  const nextPos = ((existing?.[0]?.position as number | undefined) ?? 0) + 1
  const { error } = await db.from('milestones').insert({
    project_id: projectId,
    title,
    description: description || null,
    due_date: dueDate,
    amount,
    status,
    position: nextPos,
  })
  if (error) return { ok: false, error: error.message }

  await recalculateProjectProgressFromMilestones(projectId)
  await logActivity({
    entityType: 'project',
    entityId: projectId,
    projectId,
    activityType: 'audit',
    title: `Added milestone: ${title}`,
    actor,
  })

  revalidatePath(`/admin/projects/${projectId}`)
  revalidatePath('/admin/projects')
  revalidatePath('/dashboard')
  return { ok: true, message: `Milestone "${title}" added.` }
}

export async function updateMilestoneStatus(
  milestoneId: string,
  status: string
): Promise<{ ok: boolean; error?: string }> {
  const actor = await requireStaff()
  const db = admin()
  const { data: m } = await db
    .from('milestones')
    .select('project_id,title')
    .eq('id', milestoneId)
    .single()
  if (!m) return { ok: false, error: 'Milestone not found.' }
  if (!(await ensureMemberHasProject(actor.id, actor.role, m.project_id))) {
    return { ok: false, error: 'Not assigned to this project.' }
  }

  const { error } = await db
    .from('milestones')
    .update({ status, updated_at: new Date().toISOString() })
    .eq('id', milestoneId)
  if (error) return { ok: false, error: error.message }

  await recalculateProjectProgressFromMilestones(m.project_id)
  await logActivity({
    entityType: 'project',
    entityId: m.project_id,
    projectId: m.project_id,
    activityType: 'status_change',
    title: `Milestone "${m.title}" → ${status}`,
    actor,
  })

  revalidatePath(`/admin/projects/${m.project_id}`)
  revalidatePath('/admin/projects')
  revalidatePath('/dashboard')
  return { ok: true }
}

export async function deleteMilestone(milestoneId: string): Promise<{ ok: boolean }> {
  const actor = await requireManagerOrAdmin()
  const db = admin()
  const { data: m } = await db
    .from('milestones')
    .select('project_id,title')
    .eq('id', milestoneId)
    .single()
  if (!m) return { ok: false }
  await db.from('milestones').delete().eq('id', milestoneId)
  await recalculateProjectProgressFromMilestones(m.project_id)
  await logActivity({
    entityType: 'project',
    entityId: m.project_id,
    projectId: m.project_id,
    activityType: 'audit',
    title: `Removed milestone "${m.title}"`,
    actor,
  })
  revalidatePath(`/admin/projects/${m.project_id}`)
  revalidatePath('/dashboard')
  return { ok: true }
}

export async function addTask(_: ActionState, f: FormData): Promise<ActionState> {
  await requireManagerOrAdmin()
  const projectId = s(f, 'project_id')
  const milestoneId = s(f, 'milestone_id') || null
  const title = s(f, 'title')
  const assigneeId = s(f, 'assignee_id') || null
  const priority = s(f, 'priority') || 'medium'
  const dueDate = s(f, 'due_date') || null

  if (!projectId || !title) return { ok: false, error: 'Task title is required.' }

  const { error } = await admin().from('tasks').insert({
    project_id: projectId,
    milestone_id: milestoneId,
    title,
    assignee_id: assigneeId,
    priority,
    status: 'todo',
    due_date: dueDate,
  })
  if (error) return { ok: false, error: error.message }

  revalidatePath(`/admin/projects/${projectId}`)
  revalidatePath('/admin/my-tasks')
  revalidatePath('/admin/calendar')
  return { ok: true, message: `Task "${title}" added.` }
}

export async function updateTaskStatus(taskId: string, status: string): Promise<{ ok: boolean }> {
  const actor = await requireStaff()
  const db = admin()
  const { data: t } = await db
    .from('tasks')
    .select('project_id,assignee_id')
    .eq('id', taskId)
    .single()
  if (!t) return { ok: false }
  if (actor.role === 'member' && t.assignee_id !== actor.id) return { ok: false }
  if (!(await ensureMemberHasProject(actor.id, actor.role, t.project_id))) return { ok: false }

  await db.from('tasks').update({ status }).eq('id', taskId)
  revalidatePath(`/admin/projects/${t.project_id}`)
  revalidatePath('/admin/my-tasks')
  return { ok: true }
}

export async function deleteTask(taskId: string): Promise<{ ok: boolean }> {
  await requireManagerOrAdmin()
  const db = admin()
  const { data: t } = await db.from('tasks').select('project_id').eq('id', taskId).single()
  if (!t) return { ok: false }
  await db.from('tasks').delete().eq('id', taskId)
  revalidatePath(`/admin/projects/${t.project_id}`)
  revalidatePath('/admin/my-tasks')
  revalidatePath('/admin/calendar')
  return { ok: true }
}

export async function addQuickTodo(_: ActionState, f: FormData): Promise<ActionState> {
  await requireManagerOrAdmin()
  const title = s(f, 'title')
  const dueDate = s(f, 'due_date') || new Date().toISOString().slice(0, 10)
  const assignedTo = s(f, 'assigned_to') || null
  if (!title) return { ok: false, error: 'Please enter the must-do work item.' }

  const { error } = await admin().from('reminders').insert({
    title,
    due_date: dueDate,
    entity_type: 'todo',
    assigned_to: assignedTo,
    completed: false,
  })
  if (error) return { ok: false, error: error.message }

  revalidatePath('/admin/my-tasks')
  revalidatePath('/admin/calendar')
  return { ok: true, message: 'Must-do item added.' }
}

export async function toggleQuickTodo(todoId: string, completed: boolean): Promise<{ ok: boolean }> {
  const actor = await requireStaff()
  const db = admin()
  if (actor.role === 'member') {
    const { data: item } = await db
      .from('reminders')
      .select('assigned_to')
      .eq('id', todoId)
      .single()
    if (!item || (item.assigned_to && item.assigned_to !== actor.id)) {
      return { ok: false }
    }
  }
  await db
    .from('reminders')
    .update({
      completed,
      completed_at: completed ? new Date().toISOString() : null,
    })
    .eq('id', todoId)
  revalidatePath('/admin/my-tasks')
  return { ok: true }
}

export async function deleteQuickTodo(todoId: string): Promise<{ ok: boolean }> {
  await requireManagerOrAdmin()
  await admin().from('reminders').delete().eq('id', todoId)
  revalidatePath('/admin/my-tasks')
  revalidatePath('/admin/calendar')
  return { ok: true }
}

export async function assignProjectMembers(_: ActionState, f: FormData): Promise<ActionState> {
  const actor = await requireManagerOrAdmin()
  const projectId = s(f, 'project_id')
  const memberIds = f.getAll('member_ids').map(v => String(v)).filter(Boolean)
  if (!projectId) return { ok: false, error: 'Project id missing.' }

  const db = admin()
  await db.from('project_members').delete().eq('project_id', projectId)
  if (memberIds.length > 0) {
    await db
      .from('project_members')
      .insert(memberIds.map(uid => ({ project_id: projectId, user_id: uid })))
  }

  await logActivity({
    entityType: 'project',
    entityId: projectId,
    projectId,
    activityType: 'audit',
    title: `Updated project team (${memberIds.length} assigned)`,
    actor,
  })

  revalidatePath(`/admin/projects/${projectId}`)
  revalidatePath('/admin/projects')
  return { ok: true, message: 'Team members updated.' }
}

export async function deleteProjectFile(fileId: string): Promise<{ ok: boolean }> {
  await requireManagerOrAdmin()
  const db = admin()
  const { data: file } = await db
    .from('files')
    .select('storage_path,project_id,client_id')
    .eq('id', fileId)
    .single()
  if (!file) return { ok: false }
  await deletePrivateFile(file.storage_path)
  await db.from('files').delete().eq('id', fileId)
  if (file.project_id) revalidatePath(`/admin/projects/${file.project_id}`)
  if (file.client_id) revalidatePath(`/admin/clients/${file.client_id}`)
  revalidatePath('/dashboard')
  return { ok: true }
}
