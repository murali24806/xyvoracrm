'use client'
import { useEffect, useState } from 'react'

export default function AppSplash() {
  const [visible, setVisible] = useState(false)
  const [leaving, setLeaving] = useState(false)

  useEffect(() => {
    try {
      if (sessionStorage.getItem('xyvora_splash_seen') === '1') return
      sessionStorage.setItem('xyvora_splash_seen', '1')
    } catch {
      return
    }
    setVisible(true)
    const t1 = setTimeout(() => setLeaving(true), 1050)
    const t2 = setTimeout(() => setVisible(false), 1450)
    return () => {
      clearTimeout(t1)
      clearTimeout(t2)
    }
  }, [])

  if (!visible) return null

  return (
    <div
      className={leaving ? 'app-splash leaving' : 'app-splash'}
      aria-hidden="true"
    >
      <div className="app-splash-inner">
        <div className="app-splash-logo-wrap">
          <img
            src="/icons/icon-192.png"
            alt="XyvorA"
            className="app-splash-logo"
          />
          <span className="app-splash-ring" />
        </div>
        <span className="app-splash-wordmark">XyvorA</span>
        <div className="app-splash-bar">
          <i />
        </div>
      </div>
    </div>
  )
}
