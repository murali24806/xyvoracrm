'use client'

import { useEffect, useRef } from 'react'

type GrainGradientProps = {
  colors?: string[]
  colorBack?: string
  speed?: number
  noise?: number
  className?: string
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '').slice(0, 6)
  const num = parseInt(clean || '000000', 16)
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255]
}

/**
 * Lightweight 60fps canvas corner grain-gradient animation matching the
 * GrainGradient aesthetic with zero external shader dependencies.
 */
export function GrainGradient({
  colors = ['#e6f0fa', '#466e97', '#305e8c', '#1e3a5f'],
  colorBack = '#0c1c30',
  speed = 1,
  noise = 0.22,
  className = '',
}: GrainGradientProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const parsed = colors.map(hexToRgb)
    let raf = 0
    let start = performance.now()
    let width = 0
    let height = 0

    // Pre-generate a tileable film-grain pattern once for smooth 60fps compositing
    const grainSize = 180
    const grainCanvas = document.createElement('canvas')
    grainCanvas.width = grainSize
    grainCanvas.height = grainSize
    const gCtx = grainCanvas.getContext('2d')
    if (gCtx) {
      const img = gCtx.createImageData(grainSize, grainSize)
      const alpha = Math.round(Math.max(0, Math.min(1, noise)) * 255)
      for (let i = 0; i < img.data.length; i += 4) {
        const v = Math.floor(Math.random() * 255)
        img.data[i] = v
        img.data[i + 1] = v
        img.data[i + 2] = v
        img.data[i + 3] = alpha
      }
      gCtx.putImageData(img, 0, 0)
    }
    const grainPattern = ctx.createPattern(grainCanvas, 'repeat')

    const resize = () => {
      const rect = canvas.getBoundingClientRect()
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5)
      width = Math.max(1, Math.floor(rect.width))
      height = Math.max(1, Math.floor(rect.height))
      canvas.width = Math.floor(width * dpr)
      canvas.height = Math.floor(height * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }

    resize()
    const ro = new ResizeObserver(resize)
    ro.observe(canvas)

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches

    const draw = (now: number) => {
      const t = prefersReduced ? 0 : ((now - start) / 1000) * 0.42 * speed

      ctx.fillStyle = colorBack
      ctx.fillRect(0, 0, width, height)

      // Four softly drifting corner radial gradients
      const corners = [
        {
          x: width * (0.14 + Math.sin(t * 0.9) * 0.14),
          y: height * (0.12 + Math.cos(t * 0.7) * 0.12),
          r: Math.max(width, height) * 0.78,
          c: parsed[0] ?? [230, 240, 250],
          a: 0.72,
        },
        {
          x: width * (0.88 + Math.cos(t * 0.8) * 0.12),
          y: height * (0.16 + Math.sin(t * 0.65) * 0.14),
          r: Math.max(width, height) * 0.82,
          c: parsed[1] ?? [70, 110, 151],
          a: 0.88,
        },
        {
          x: width * (0.82 + Math.sin(t * 0.75 + 1.4) * 0.16),
          y: height * (0.86 + Math.cos(t * 0.85) * 0.12),
          r: Math.max(width, height) * 0.86,
          c: parsed[2] ?? [48, 94, 140],
          a: 0.92,
        },
        {
          x: width * (0.18 + Math.cos(t * 0.6 + 2.2) * 0.16),
          y: height * (0.84 + Math.sin(t * 0.95) * 0.12),
          r: Math.max(width, height) * 0.84,
          c: parsed[3] ?? [30, 58, 95],
          a: 0.9,
        },
      ]

      ctx.globalCompositeOperation = 'screen'
      for (const blob of corners) {
        const grad = ctx.createRadialGradient(blob.x, blob.y, 0, blob.x, blob.y, blob.r)
        grad.addColorStop(0, `rgba(${blob.c[0]}, ${blob.c[1]}, ${blob.c[2]}, ${blob.a})`)
        grad.addColorStop(0.55, `rgba(${blob.c[0]}, ${blob.c[1]}, ${blob.c[2]}, ${blob.a * 0.35})`)
        grad.addColorStop(1, `rgba(${blob.c[0]}, ${blob.c[1]}, ${blob.c[2]}, 0)`)
        ctx.fillStyle = grad
        ctx.fillRect(0, 0, width, height)
      }

      // Film grain overlay
      if (grainPattern) {
        ctx.globalCompositeOperation = 'overlay'
        ctx.fillStyle = grainPattern
        ctx.fillRect(0, 0, width, height)
      }

      ctx.globalCompositeOperation = 'source-over'
      if (!prefersReduced) raf = requestAnimationFrame(draw)
    }

    raf = requestAnimationFrame(draw)
    return () => {
      cancelAnimationFrame(raf)
      ro.disconnect()
    }
  }, [colors, colorBack, speed, noise])

  return (
    <canvas
      ref={canvasRef}
      className={className}
      aria-hidden="true"
    />
  )
}
