export function clearDashCache() {
  if (typeof window === 'undefined') return
  try {
    const keys: string[] = []
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i)
      if (k && k.startsWith('xyvora_dash_')) keys.push(k)
    }
    for (const k of keys) window.localStorage.removeItem(k)
    window.sessionStorage.removeItem('xyvora_splash_seen')
  } catch {}
}
