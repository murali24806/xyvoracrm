'use client'
import { useEffect, useState } from 'react'

export default function SlowLoadNotice() {
  const [slow, setSlow] = useState(false)

  useEffect(() => {
    const t = window.setTimeout(() => setSlow(true), 4500)
    return () => window.clearTimeout(t)
  }, [])

  if (!slow) return null

  return (
    <div className="slow-load-banner" role="status">
      <span>Taking longer than usual. Check your connection or try again.</span>
      <button
        type="button"
        className="btn sm"
        onClick={() => window.location.reload()}
      >
        Retry
      </button>
    </div>
  )
}
