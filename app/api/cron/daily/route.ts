import { NextResponse, type NextRequest } from 'next/server'
import { runDailyAutomation } from '../../../../lib/cron/daily-runner'

export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET?.trim()
  if (!secret) {
    if (process.env.NODE_ENV === 'production') {
      return NextResponse.json({ error: 'Cron secret not configured' }, { status: 401 })
    }
  } else {
    const auth = req.headers.get('authorization')
    if (auth !== `Bearer ${secret}`) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }
  }

  const summary = await runDailyAutomation()
  return NextResponse.json({ ok: true, ...summary })
}
