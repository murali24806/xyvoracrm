'use client'
import { useEffect } from 'react'

/**
 * Attaches browser-side deterrents against printing, saving, right-click,
 * and common capture shortcuts while `active` is true.
 */
export function useCaptureGuard(active: boolean, onTrigger?: () => void) {
  useEffect(() => {
    if (!active) return

    const onKey = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase()
      const mod = e.ctrlKey || e.metaKey
      const blockedCombo =
        e.key === 'PrintScreen' ||
        e.keyCode === 44 ||
        (mod && (k === 'p' || k === 's' || k === 'u')) ||
        (mod && e.shiftKey && (k === 'i' || k === 'j' || k === 'c' || k === 's'))

      if (!blockedCombo) return
      e.preventDefault()
      if (e.key === 'PrintScreen' || e.keyCode === 44) {
        navigator.clipboard?.writeText('').catch(() => {})
      }
      onTrigger?.()
    }

    const onVisibility = () => {
      if (document.hidden) onTrigger?.()
    }

    const onBlur = () => {
      // Clicking inside the embedded prototype moves focus to the iframe; do not curtain normal interaction.
      window.setTimeout(() => {
        if (document.activeElement?.tagName !== 'IFRAME') {
          onTrigger?.()
        }
      }, 0)
    }

    window.addEventListener('keydown', onKey, true)
    window.addEventListener('keyup', onKey, true)
    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('blur', onBlur)

    return () => {
      window.removeEventListener('keydown', onKey, true)
      window.removeEventListener('keyup', onKey, true)
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('blur', onBlur)
    }
  }, [active, onTrigger])
}
