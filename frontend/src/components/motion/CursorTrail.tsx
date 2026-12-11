import { useEffect, useRef } from 'react'
import { prefersReducedMotion } from '../../lib/motion'

// A short fading line that follows the mouse.
// Off on touch screens (no cursor) and when reduced motion is on.
// It never takes clicks: pointer-events are off on the canvas.
export function CursorTrail({ color = '62, 160, 120' }: { color?: string }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)

  useEffect(() => {
    const finePointer = window.matchMedia('(pointer: fine)').matches
    if (!finePointer || prefersReducedMotion()) return
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return

    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    const resize = () => {
      canvas.width = window.innerWidth * dpr
      canvas.height = window.innerHeight * dpr
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }
    resize()

    // Each point remembers when it was made; points older than LIFE ms disappear
    const LIFE = 420
    const points: { x: number; y: number; t: number }[] = []
    let raf = 0
    let running = false

    const draw = () => {
      const now = performance.now()
      while (points.length && now - points[0].t > LIFE) points.shift()
      ctx.clearRect(0, 0, window.innerWidth, window.innerHeight)
      ctx.lineCap = 'round'
      for (let i = 1; i < points.length; i++) {
        const a = points[i - 1]
        const b = points[i]
        const life = 1 - (now - b.t) / LIFE
        ctx.strokeStyle = `rgba(${color}, ${0.55 * life})`
        ctx.lineWidth = 1 + 5 * life
        ctx.beginPath()
        ctx.moveTo(a.x, a.y)
        ctx.lineTo(b.x, b.y)
        ctx.stroke()
      }
      // Stop the loop when the trail has faded, so an idle page costs nothing
      if (points.length > 1) raf = requestAnimationFrame(draw)
      else {
        running = false
        ctx.clearRect(0, 0, window.innerWidth, window.innerHeight)
      }
    }

    const onMove = (e: PointerEvent) => {
      points.push({ x: e.clientX, y: e.clientY, t: performance.now() })
      if (points.length > 40) points.shift()
      if (!running) {
        running = true
        raf = requestAnimationFrame(draw)
      }
    }

    window.addEventListener('pointermove', onMove, { passive: true })
    window.addEventListener('resize', resize)
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('resize', resize)
    }
  }, [color])

  return <canvas ref={canvasRef} aria-hidden="true" className="pointer-events-none fixed inset-0 z-[1100] h-full w-full" />
}
