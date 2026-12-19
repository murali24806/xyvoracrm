import { redirect } from 'next/navigation'
import { admin, isManagerOrAdmin, me } from '../../../lib/sb'
import LeadsBoard, { type LeadRecord, type LeadStage } from '../../../components/LeadsBoard'

export const dynamic = 'force-dynamic'

const DEFAULT_STAGES: LeadStage[] = [
  { slug: 'new', label: 'New', position: 1, color: '#3b82f6' },
  { slug: 'contacted', label: 'Contacted', position: 2, color: '#8b5cf6' },
  { slug: 'proposal_sent', label: 'Proposal Sent', position: 3, color: '#f59e0b' },
  { slug: 'negotiation', label: 'Negotiation', position: 4, color: '#0f766e' },
  { slug: 'won', label: 'Won', position: 5, color: '#16a34a' },
  { slug: 'lost', label: 'Lost', position: 6, color: '#dc2626' },
]

export default async function LeadsPage({
  searchParams,
}: {
  searchParams: Promise<{ new?: string }>
}) {
  const user = await me()
  if (!user) redirect('/')
  if (!isManagerOrAdmin(user.role)) redirect('/admin')

  const sp = await searchParams
  const db = admin()
  const [{ data: stageRows }, { data: leadRows }] = await Promise.all([
    db.from('lead_stages').select('slug,label,position,color').order('position'),
    db.from('leads').select('*').order('created_at', { ascending: false }),
  ])

  const stages: LeadStage[] = (stageRows && stageRows.length > 0 ? stageRows : DEFAULT_STAGES).map(
    s => ({
      slug: s.slug,
      label: s.label,
      position: Number(s.position),
      color: s.color || '#0f766e',
    })
  )

  const leads: LeadRecord[] = (leadRows ?? []).map(l => ({
    id: l.id,
    name: l.name,
    company: l.company ?? '',
    phone: l.phone ?? '',
    email: l.email ?? '',
    source: l.source ?? 'website',
    service_interested: l.service_interested ?? 'website',
    budget: Number(l.budget ?? 0),
    expected_value: Number(l.expected_value ?? 0),
    stage: l.stage ?? 'new',
    next_follow_up: l.next_follow_up ?? '',
    lost_reason: l.lost_reason ?? '',
    notes: l.notes ?? '',
    converted_client_id: l.converted_client_id ?? null,
    converted_project_id: l.converted_project_id ?? null,
    created_at: l.created_at ?? '',
  }))

  return <LeadsBoard initialLeads={leads} stages={stages} openNewByDefault={sp.new === '1'} />
}
