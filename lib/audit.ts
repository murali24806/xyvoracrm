import { admin, type CurrentUser } from './sb'

export type ActivityType =
  | 'call'
  | 'meeting'
  | 'note'
  | 'email'
  | 'status_change'
  | 'invoice'
  | 'approval'
  | 'payment'
  | 'audit'

export async function logActivity({
  entityType,
  entityId,
  leadId,
  clientId,
  projectId,
  activityType,
  title,
  body,
  metadata,
  actor,
}: {
  entityType: 'lead' | 'client' | 'project' | 'invoice' | 'renewal' | 'team' | 'settings'
  entityId?: string | null
  leadId?: string | null
  clientId?: string | null
  projectId?: string | null
  activityType: ActivityType
  title: string
  body?: string | null
  metadata?: Record<string, unknown>
  actor?: Pick<CurrentUser, 'id' | 'name' | 'email' | 'role'> | null
}) {
  try {
    await admin().from('activities').insert({
      entity_type: entityType,
      entity_id: entityId ?? null,
      lead_id: leadId ?? null,
      client_id: clientId ?? null,
      project_id: projectId ?? null,
      activity_type: activityType,
      title,
      body: body ?? null,
      metadata: metadata ?? {},
      actor_id: actor?.id ?? null,
      actor_name: actor?.name || actor?.email || 'System',
      actor_role: actor?.role ?? 'system',
    })
  } catch {
    // Logging should never block primary business operations if schema isn't migrated yet
  }
}
