import { ReactNode, useEffect, useRef, useState } from 'react'
import { MODULES } from '../../lib/modules'
import { clamp01, useReducedMotion } from '../../lib/motion'
import type { DescentScene, SiteKey } from './descentScene'

const SITES: SiteKey[] = ['aquatrace', 'methanemap', 'mineregen']

// Each caption is shown over one stretch of the scroll (from, to are 0..1)
const CAPTIONS = [
  { from: 0.2, to: 0.42, kicker: 'The region', title: 'Three sites, three different problems', body: 'Groundwater under farmland, gas over a landfill, and bare ground at an open-pit mine.' },
  { from: 0.42, to: 0.6, kicker: MODULES.aquatrace.name, title: 'Well samples against drinking-water limits', body: MODULES.aquatrace.limitation },
  { from: 0.6, to: 0.76, kicker: MODULES.methanemap.name, title: 'Methane readings against their own trend', body: MODULES.methanemap.limitation },
  { from: 0.76, to: 0.94, kicker: MODULES.mineregen.name, title: 'Green cover lost and regained at the mine', body: MODULES.mineregen.limitation },
]

// How visible a caption is at progress p: fades in and out at the edges of its range
function captionOpacity(p: number, from: number, to: number) {
  const edge = 0.04
  return clamp01(Math.min((p - from) / edge, (to - p) / edge))
}

function hasWebGL(): boolean {
  try {
    const c = document.createElement('canvas')
    return !!(c.getContext('webgl2') || c.getContext('webgl'))
  } catch {
    return false
  }
}

// Scroll-scrubbed fly-in: the page scroll drives a camera from orbit down to each site.
// `intro` is the opening headline and buttons, shown over the first stretch.
export function DescentHero({ intro }: { intro: ReactNode }) {
  const reduced = useReducedMotion()
  const sectionRef = useRef<HTMLElement | null>(null)
  const stickyRef = useRef<HTMLDivElement | null>(null)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const sceneRef = useRef<DescentScene | null>(null)
  const labelRefs = useRef<Record<string, HTMLDivElement | null>>({})
  const [progress, setProgress] = useState(0)
  const [webgl, setWebgl] = useState<'loading' | 'ready' | 'none'>('loading')
  // Reduced motion or no WebGL: one still view, no scroll-driven camera
  const still = reduced || webgl === 'none'

  // Load three.js only when this page is opened (it is a big library)
  useEffect(() => {
    if (!hasWebGL()) {
      setWebgl('none')
      return
    }
    let disposed = false
    import('./descentScene')
      .then(({ createDescentScene }) => {
        if (disposed || !canvasRef.current) return
        sceneRef.current = createDescentScene(canvasRef.current, {
          animate: !reduced,
          onLabels: (pos) => {
            for (const key of SITES) {
              const el = labelRefs.current[key]
              if (!el) continue
              const s = pos[key]
              el.style.transform = `translate3d(${s.x}px, ${s.y}px, 0) translate(-50%, -100%)`
              el.style.opacity = s.visible ? '1' : '0'
            }
          },
        })
        const el = stickyRef.current!
        // The still view is the overhead one, which needs no labels over the headline
        if (reduced) sceneRef.current.setProgress(0.06)
        sceneRef.current.resize(el.clientWidth, el.clientHeight)
        sceneRef.current.setRunning(true)
        setWebgl('ready')
      })
      .catch(() => setWebgl('none'))
    return () => {
      disposed = true
      sceneRef.current?.dispose()
      sceneRef.current = null
    }
  }, [reduced])

  // Scroll position inside the tall section -> progress 0..1
  useEffect(() => {
    const onScroll = () => {
      const sec = sectionRef.current
      if (!sec || still) return
      const rect = sec.getBoundingClientRect()
      const p = clamp01(-rect.top / Math.max(1, rect.height - window.innerHeight))
      setProgress(p)
      sceneRef.current?.setProgress(p)
    }
    const onResize = () => {
      const el = stickyRef.current
      if (el) sceneRef.current?.resize(el.clientWidth, el.clientHeight)
      onScroll()
    }
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onResize)
    return () => {
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onResize)
    }
  }, [webgl, still])

  // Pause rendering when the hero is off screen or the tab is hidden
  useEffect(() => {
    const sec = sectionRef.current
    if (!sec || webgl !== 'ready') return
    let visible = true
    const update = () => sceneRef.current?.setRunning(visible && !document.hidden)
    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting
      update()
    })
    io.observe(sec)
    document.addEventListener('visibilitychange', update)
    return () => {
      io.disconnect()
      document.removeEventListener('visibilitychange', update)
    }
  }, [webgl])

  const onPointerMove = (e: React.PointerEvent) => {
    if (reduced || e.pointerType !== 'mouse') return
    const r = e.currentTarget.getBoundingClientRect()
    sceneRef.current?.setPointer(((e.clientX - r.left) / r.width) * 2 - 1, -(((e.clientY - r.top) / r.height) * 2 - 1))
  }

  const introOpacity = still ? 1 : clamp01(1 - (progress - 0.1) / 0.08)

  return (
    <section ref={sectionRef} className="relative bg-[#0c1612]" style={{ height: still ? 'auto' : '460vh' }} aria-label="Introduction">
      <div
        ref={stickyRef}
        onPointerMove={onPointerMove}
        className={`${still ? 'relative h-[88vh] min-h-[560px]' : 'sticky top-0 h-screen'} overflow-hidden`}
      >
        {/* Still backdrop: shown while three.js loads, and instead of it when WebGL is missing */}
        <div aria-hidden="true" className="hero-fallback absolute inset-0" />
        <canvas
          ref={canvasRef}
          aria-hidden="true"
          className={`absolute inset-0 h-full w-full transition-opacity duration-700 ${webgl === 'ready' ? 'opacity-100' : 'opacity-0'}`}
        />
        {/* Darken the top and bottom so white text stays readable on the bright sky */}
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/45 via-transparent to-black/50" />

        {/* Site labels that follow the 3D beacons */}
        {webgl === 'ready' &&
          !still &&
          SITES.map((key) => (
            <div
              key={key}
              ref={(el) => {
                labelRefs.current[key] = el
              }}
              aria-hidden="true"
              className="pointer-events-none absolute left-0 top-0 whitespace-nowrap rounded-sm bg-black/60 px-2 py-1 text-xs font-semibold text-white opacity-0 backdrop-blur-sm transition-opacity duration-300"
              style={{ boxShadow: `inset 3px 0 0 ${MODULES[key].color}` }}
            >
              {MODULES[key].name} · {MODULES[key].subject}
            </div>
          ))}

        {/* Opening headline */}
        <div
          className="absolute inset-0 flex items-center"
          style={{ opacity: introOpacity, visibility: introOpacity < 0.02 ? 'hidden' : 'visible' }}
        >
          <div className="mx-auto w-full max-w-6xl px-4 sm:px-6">{intro}</div>
        </div>

        {/* Captions for each stage of the fly-in */}
        {!still &&
          CAPTIONS.map((c) => {
            const o = captionOpacity(progress, c.from, c.to)
            return (
              <div
                key={c.title}
                className="absolute inset-x-0 bottom-10 sm:bottom-16"
                style={{ opacity: o, transform: `translateY(${(1 - o) * 14}px)`, visibility: o < 0.02 ? 'hidden' : 'visible' }}
              >
                <div className="mx-auto max-w-6xl px-4 sm:px-6">
                  <div className="max-w-md rounded-md bg-black/55 p-5 text-white backdrop-blur-md">
                    <div className="text-xs font-semibold uppercase tracking-wider text-white/70">{c.kicker}</div>
                    <h2 className="mt-1 text-2xl font-bold text-white">{c.title}</h2>
                    <p className="mt-2 text-sm leading-relaxed text-white/80">{c.body}</p>
                  </div>
                </div>
              </div>
            )
          })}

        {/* Scroll progress rail */}
        {!still && (
          <div aria-hidden="true" className="absolute right-4 top-1/2 hidden h-40 w-px -translate-y-1/2 bg-white/25 sm:block">
            <div className="w-px bg-white" style={{ height: `${progress * 100}%` }} />
          </div>
        )}
        {!still && (
          <div
            aria-hidden="true"
            className="absolute inset-x-0 bottom-4 text-center text-xs font-medium tracking-wide text-white/70"
            style={{ opacity: introOpacity }}
          >
            Scroll to fly in
            <span className="scroll-cue mx-auto mt-2 block h-6 w-px bg-white/70" />
          </div>
        )}
      </div>
    </section>
  )
}
