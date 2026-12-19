'use server'
import { revalidatePath } from 'next/cache'
import { admin, requireManagerOrAdmin, requireStaff } from '../sb'
import { logActivity, type ActivityType } from '../audit'
import { createInviteLink } from '../invites'
import type { ActionState } from '../../app/actions'

const s = (f: FormData, k: string) => String(f.get(k) ?? '').trim()

export async function createLead(_: ActionState, f: FormData): Promise<ActionState> {
  const actor = await requireManagerOrAdmin()
  const name = s(f, 'name')
  const company = s(f, 'company')
  const phone = s(f, 'phone')
  const email = s(f, 'email').toLowerCase()
  const source = s(f, 'source') || 'website'
  const serviceInterested = s(f, 'service_interested') || 'website'
  const budget = Math.max(0, Number(s(f, 'budget')) || 0)
  const expectedValue = Math.max(0, Number(s(f, 'expected_value')) || budget)
  const stage = s(f, 'stage') || 'new'
  const nextFollowUp = s(f, 'next_follow_up') || null
  const notes = s(f, 'notes')
  const assignedTo = s(f, 'assigned_to') || actor.id

  if (!name) return { ok: false, error: 'Lead name is required.' }

  const db = admin()
  const { data: lead, error } = await db
    .from('leads')
    .insert({
      name,
      company: company || null,
      phone: phone || null,
      email: email || null,
      source,
      service_interested: serviceInterested,
      budget,
      expected_value: expectedValue,
      stage,
      next_follow_up: nextFollowUp,
      notes: notes || null,
      assigned_to: assignedTo,
      created_by: actor.id,
    })
    .select('id')
    .single()

  if (error || !lead) return { ok: false, error: error?.message ?? 'Failed to add lead.' }

  if (nextFollowUp) {
    await db.from('reminders').insert({
      title: `Follow up with ${name}${company ? ` (${company})` : ''}`,
      due_date: nextFollowUp,
      entity_type: 'lead',
      entity_id: lead.id,
      lead_id: lead.id,
      assigned_to: assignedTo,
    })
  }

  await logActivity({
    entityType: 'lead',
    entityId: lead.id,
    leadId: lead.id,
    activityType: 'audit',
    title: `Lead created: ${name}`,
    body: `Source: ${source} • Service: ${serviceInterested}`,
    actor,
  })

  revalidatePath('/admin')
  revalidatePath('/admin/leads')
  return { ok: true, message: `Added lead "${name}".` }
}

export async function updateLead(_: ActionState, f: FormData): Promise<ActionState> {
  const actor = await requireManagerOrAdmin()
  const id = s(f, 'id')
  const name = s(f, 'name')
  if (!id || !name) return { ok: false, error: 'Lead name is required.' }

  const stage = s(f, 'stage') || 'new'
  const lostReason = s(f, 'lost_reason')
  const nextFollowUp = s(f, 'next_follow_up') || null
  const budget = Math.max(0, Number(s(f, 'budget')) || 0)
  const expectedValue = Math.max(0, Number(s(f, 'expected_value')) || 0)

  const db = admin()
  const { data: prev } = await db.from('leads').select('stage').eq('id', id).single()

  const { error } = await db
    .from('leads')
    .update({
      name,
      company: s(f, 'company') || null,
      phone: s(f, 'phone') || null,
      email: s(f, 'email').toLowerCase() || null,
      source: s(f, 'source') || 'website',
      service_interested: s(f, 'service_interested') || 'website',
      budget,
      expected_value: expectedValue,
      stage,
      next_follow_up: nextFollowUp,
      lost_reason: stage === 'lost' ? lostReason || null : null,
      notes: s(f, 'notes') || null,
      updated_at: new Date().toISOString(),
    })
    .eq('id', id)

  if (error) return { ok: false, error: error.message }

  await logActivity({
    entityType: 'lead',
    entityId: id,
    leadId: id,
    activityType: prev?.stage !== stage ? 'status_change' : 'audit',
    title:
      prev?.stage !== stage
        ? `Lead "${name}" moved to ${stage}`
        : `Updated lead "${name}"`,
    body: stage === 'lost' && lostReason ? `Lost reason: ${lostReason}` : undefined,
    actor,
  })

  revalidatePath('/admin')
  revalidatePath('/admin/leads')
  return { ok: true, message: `Saved lead "${name}".` }
}

export async function moveLeadStage(
  leadId: string,
  stage: string,
  lostReason?: string
): Promise<{ ok: boolean; error?: string }> {
  const actor = await requireManagerOrAdmin()
  const db = admin()
  const { data: prev } = await db.from('leads').select('name,stage').eq('id', leadId).single()
  if (!prev) return { ok: false, error: 'Lead not found.' }

  const { error } = await db
    .from('leads')
    .update({
      stage,
      lost_reason: stage === 'lost' ? lostReason || null : null,
      updated_at: new Date().toISOString(),
    })
    .eq('id', leadId)

  if (error) return { ok: false, error: error.message }

  if (prev.stage !== stage) {
    await logActivity({
      entityType: 'lead',
      entityId: leadId,
      leadId,
      activityType: 'status_change',
      title: `Stage changed: ${prev.stage} → ${stage}`,
      body: lostReason ? `Lost reason: ${lostReason}` : undefined,
      actor,
    })
  }

  revalidatePath('/admin')
  revalidatePath('/admin/leads')
  return { ok: true }
}

export async function deleteLead(_: ActionState, f: FormData): Promise<ActionState> {
  const actor = await requireManagerOrAdmin()
  const id = s(f, 'id')
  const { error } = await admin().from('leads').delete().eq('id', id)
  if (error) return { ok: false, error: error.message }

  await logActivity({
    entityType: 'lead',
    entityId: id,
    activityType: 'audit',
    title: 'Deleted lead',
    actor,
  })

  revalidatePath('/admin')
  revalidatePath('/admin/leads')
  return { ok: true, message: 'Lead deleted.' }
}

export async function convertLeadToClient(_: ActionState, f: FormData): Promise<ActionState> {
  const actor = await requireManagerOrAdmin()
  const leadId = s(f, 'lead_id')
  const projectTitle = s(f, 'project_title')
  const overrideEmail = s(f, 'email').toLowerCase()

  const db = admin()
  const { data: lead, error: leadErr } = await db
    .from('leads')
    .select('*')
    .eq('id', leadId)
    .single()
  if (leadErr || !lead) return { ok: false, error: 'Lead not found.' }
  if (lead.converted_client_id) {
    return { ok: false, error: 'This lead has already been converted.' }
  }

  const email = overrideEmail || (lead.email ?? '').trim().toLowerCase()
  if (!email) {
    return { ok: false, error: 'An email address is required to create the client portal account.' }
  }

  const invite = await createInviteLink({
    email,
    name: lead.name,
    role: 'client',
    userMetadata: {
      company: lead.company ?? '',
      phone: lead.phone ?? '',
      admin_note: lead.notes ?? '',
    },
  })
  if (!invite.ok || !invite.userId) {
    return { ok: false, error: invite.error ?? 'Could not create client account.' }
  }

  await db.from('profiles').update({ phone: lead.phone || null }).eq('id', invite.userId)
  await db.from('client_details').upsert({
    client_id: invite.userId,
    company: lead.company || null,
    phone: lead.phone || null,
    source: lead.source || null,
    admin_note: lead.notes || null,
    updated_at: new Date().toISOString(),
  })

  const finalProjectTitle =
    projectTitle ||
    `${lead.company || lead.name} — ${String(lead.service_interested || 'Website').toUpperCase()}`

  const { data: project, error: projErr } = await db
    .from('projects')
    .insert({
      client_id: invite.userId,
      title: finalProjectTitle,
      status: 'Active',
      service_type: lead.service_interested || 'website',
      budget: Number(lead.expected_value || lead.budget || 0),
      start_date: new Date().toISOString().slice(0, 10),
      notes: lead.notes || null,
    })
    .select('id')
    .single()

  if (projErr || !project) {
    return { ok: false, error: projErr?.message ?? 'Client created, but project creation failed.' }
  }

  await db
    .from('leads')
    .update({
      stage: 'won',
      email,
      converted_client_id: invite.userId,
      converted_project_id: project.id,
      updated_at: new Date().toISOString(),
    })
    .eq('id', leadId)

  await logActivity({
    entityType: 'client',
    entityId: invite.userId,
    leadId,
    clientId: invite.userId,
    projectId: project.id,
    activityType: 'status_change',
    title: `Converted lead "${lead.name}" to client & project "${finalProjectTitle}"`,
    actor,
  })

  revalidatePath('/admin')
  revalidatePath('/admin/leads')
  revalidatePath('/admin/clients')
  revalidatePath('/admin/projects')
  return {
    ok: true,
    clientId: invite.userId,
    projectId: project.id,
    inviteUrl: invite.inviteUrl,
    emailed: invite.emailed,
    message: `Converted "${lead.name}" into a client and created project "${finalProjectTitle}".`,
  }
}

export async function addActivityNote(_: ActionState, f: FormData): Promise<ActionState> {
  const actor = await requireStaff()
  const entityType = (s(f, 'entity_type') || 'client') as 'lead' | 'client' | 'project'
  const entityId = s(f, 'entity_id')
  const leadId = s(f, 'lead_id') || (entityType === 'lead' ? entityId : null)
  const clientId = s(f, 'client_id') || (entityType === 'client' ? entityId : null)
  const projectId = s(f, 'project_id') || (entityType === 'project' ? entityId : null)
  const activityType = (s(f, 'activity_type') || 'note') as ActivityType
  const title = s(f, 'title')
  const body = s(f, 'body')

  if (!title) return { ok: false, error: 'Activity summary is required.' }

  await logActivity({
    entityType,
    entityId: entityId || leadId || clientId || projectId,
    leadId,
    clientId,
    projectId,
    activityType,
    title,
    body: body || null,
    actor,
  })

  revalidatePath('/admin')
  revalidatePath('/admin/leads')
  if (clientId) revalidatePath(`/admin/clients/${clientId}`)
  if (projectId) revalidatePath(`/admin/projects/${projectId}`)
  return { ok: true, message: 'Activity logged.' }
}

export async function createReminder(_: ActionState, f: FormData): Promise<ActionState> {
  const actor = await requireManagerOrAdmin()
  const title = s(f, 'title')
  const dueDate = s(f, 'due_date')
  const entityType = s(f, 'entity_type') || 'lead'
  const leadId = s(f, 'lead_id') || null
  const clientId = s(f, 'client_id') || null
  const assignedTo = s(f, 'assigned_to') || actor.id

  if (!title || !dueDate) return { ok: false, error: 'Reminder title and due date are required.' }

  const { error } = await admin().from('reminders').insert({
    title,
    due_date: dueDate,
    entity_type: entityType,
    entity_id: leadId || clientId,
    lead_id: leadId,
    client_id: clientId,
    assigned_to: assignedTo,
  })
  if (error) return { ok: false, error: error.message }

  revalidatePath('/admin')
  revalidatePath('/admin/calendar')
  if (clientId) revalidatePath(`/admin/clients/${clientId}`)
  return { ok: true, message: 'Follow-up reminder scheduled.' }
}

export async function toggleReminder(id: string, completed: boolean): Promise<{ ok: boolean }> {
  const actor = await requireStaff()
  const db = admin()
  const { data: rem } = await db.from('reminders').select('assigned_to').eq('id', id).single()
  if (actor.role === 'member' && rem?.assigned_to && rem.assigned_to !== actor.id) {
    return { ok: false }
  }
  await db
    .from('reminders')
    .update({ completed, completed_at: completed ? new Date().toISOString() : null })
    .eq('id', id)
  revalidatePath('/admin')
  return { ok: true }
}
