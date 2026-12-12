export type PrototypeSecret = {
  url: string
  timerEnabled: boolean
  timerMinutes: number
  timerStartedAt: string | null
}

const DEFAULT_MINUTES = 15

export function parseSecret(raw?: string | null): PrototypeSecret {
  const empty: PrototypeSecret = {
    url: '',
    timerEnabled: false,
    timerMinutes: DEFAULT_MINUTES,
    timerStartedAt: null,
  }
  if (!raw) return empty
  const trimmed = raw.trim()
  if (!trimmed) return empty

  if (trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed) as Partial<PrototypeSecret>
      const mins = Number(parsed.timerMinutes)
      return {
        url: typeof parsed.url === 'string' ? parsed.url.trim() : '',
        timerEnabled: Boolean(parsed.timerEnabled),
        timerMinutes: Number.isFinite(mins) && mins >= 1 ? Math.min(1440, Math.round(mins)) : DEFAULT_MINUTES,
        timerStartedAt: typeof parsed.timerStartedAt === 'string' ? parsed.timerStartedAt : null,
      }
    } catch {
      return { ...empty, url: trimmed }
    }
  }

  return { ...empty, url: trimmed }
}

export function serializeSecret(sec: PrototypeSecret): string | null {
  const url = sec.url.trim()
  if (!url) return null
  const mins = Math.min(1440, Math.max(1, Math.round(Number(sec.timerMinutes) || DEFAULT_MINUTES)))
  if (!sec.timerEnabled && mins === DEFAULT_MINUTES && !sec.timerStartedAt) {
    return url
  }
  return JSON.stringify({
    url,
    timerEnabled: Boolean(sec.timerEnabled),
    timerMinutes: mins,
    timerStartedAt: sec.timerStartedAt ?? null,
  })
}

export function getTimerStatus(sec: PrototypeSecret, now = Date.now()) {
  if (!sec.timerEnabled) {
    return {
      enabled: false,
      minutes: sec.timerMinutes,
      startedAt: null as string | null,
      expiresAt: null as number | null,
      remainingMs: null as number | null,
      expired: false,
    }
  }

  const durationMs = sec.timerMinutes * 60_000
  if (!sec.timerStartedAt) {
    return {
      enabled: true,
      minutes: sec.timerMinutes,
      startedAt: null as string | null,
      expiresAt: null as number | null,
      remainingMs: durationMs,
      expired: false,
    }
  }

  const startMs = new Date(sec.timerStartedAt).getTime()
  if (Number.isNaN(startMs)) {
    return {
      enabled: true,
      minutes: sec.timerMinutes,
      startedAt: null,
      expiresAt: null,
      remainingMs: durationMs,
      expired: false,
    }
  }

  const expiresAt = startMs + durationMs
  const remainingMs = Math.max(0, expiresAt - now)
  return {
    enabled: true,
    minutes: sec.timerMinutes,
    startedAt: sec.timerStartedAt,
    expiresAt,
    remainingMs,
    expired: remainingMs <= 0,
  }
}
