import { useEffect, useMemo, useRef } from 'react'
import { prefersReducedMotion } from '../../lib/motion'

// Wobbly closed loops around a centre point, like contour lines on a survey map.
function contourPath(cx: number, cy: number, r: number, seed: number): string {
  const steps = 72
  let d = ''
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * Math.PI * 2
    const wobble = 1 + 0.09 * Math.sin(3 * a + seed) + 0.05 * Math.sin(5 * a + seed * 1.7) + 0.03 * Math.cos(7 * a + seed * 0.6)
    const x = cx + Math.cos(a) * r * wobble
    const y = cy + Math.sin(a) * r * wobble * 0.78
    d += `${i === 0 ? 'M' : 'L'}${x.toFixed(1)} ${y.toFixed(1)}`
  }
  return d + 'Z'
}

// Three "hills" in the module colours: water, methane, land
const CENTRES = [
  { x: 260, y: 300, color: '#1D6AA8', seed: 1.3 },
  { x: 1180, y: 220, color: '#A85B12', seed: 4.1 },
  { x: 860, y: 820, color: '#4A7A2B', seed: 2.7 },
]

// Fixed, faint contour-line backdrop for the app pages.
// It drifts very slowly and moves at a fraction of the scroll speed (parallax),
// so content appears to sit above the map. Reduced motion: it stays still.
export function TopoBackground() {
  const layerRef = useRef<SVGSVGElement | null>(null)

  const paths = useMemo(
    () =>
      CENTRES.flatMap((c) =>
        Array.from({ length: 9 }, (_, i) => ({ d: contourPath(c.x, c.y, 60 + i * 46, c.seed + i * 0.35), color: c.color, major: i % 4 === 0 })),
      ),
    [],
  )

  useEffect(() => {
    if (prefersReducedMotion()) return
    let raf = 0
    const onScroll = () => {
      cancelAnimationFrame(raf)
      raf = requestAnimationFrame(() => {
        if (layerRef.current) layerRef.current.style.transform = `translate3d(0, ${-window.scrollY * 0.12}px, 0)`
      })
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('scroll', onScroll)
    }
  }, [])

  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
      <svg ref={layerRef} className="absolute -inset-x-[10%] -top-[10%] h-[140%] w-[120%]" viewBox="0 0 1440 1100" preserveAspectRatio="xMidYMid slice">
        <g className="topo-drift">
          {paths.map((p, i) => (
            <path key={i} d={p.d} fill="none" stroke={p.color} strokeOpacity={p.major ? 0.16 : 0.08} strokeWidth={p.major ? 1.4 : 1} />
          ))}
        </g>
      </svg>
    </div>
  )
}
