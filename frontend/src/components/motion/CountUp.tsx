import { useEffect, useRef, useState } from 'react'
import { easeOutCubic, prefersReducedMotion } from '../../lib/motion'

interface CountUpProps {
  value: number
  format?: (n: number) => string
  duration?: number
}

// Rolls a number from its last value to the new one, so a change is noticed.
// The final value is always exact; only the in-between frames are rounded.
export function CountUp({ value, format = (n) => Math.round(n).toLocaleString('en-IN'), duration = 600 }: CountUpProps) {
  const [shown, setShown] = useState(value)
  const from = useRef(value)

  useEffect(() => {
    if (prefersReducedMotion() || from.current === value) {
      from.current = value
      setShown(value)
      return
    }
    const start = performance.now()
    const a = from.current
    let raf = 0
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration)
      setShown(a + (value - a) * easeOutCubic(t))
      if (t < 1) raf = requestAnimationFrame(tick)
      else from.current = value
    }
    raf = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(raf)
      from.current = value
    }
  }, [value, duration])

  return (
    <span className="tabular-nums">
      <span aria-hidden="true">{format(shown)}</span>
      {/* Screen readers get the final number only, not every frame */}
      <span className="sr-only">{format(value)}</span>
    </span>
  )
}
