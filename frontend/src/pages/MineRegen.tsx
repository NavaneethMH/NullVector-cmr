import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { API_BASE, apiFetch } from '../api/client'
import { EvidenceBadge } from '../components/EvidenceBadge'
import { ErrorState } from '../components/States'
import { LiveSatellitePanel } from '../components/LiveSatellitePanel'
import { SitePicker } from '../components/SitePicker'
import { BasemapToggle, DemoDataLine, MapWorkspace } from '../components/workspace/MapWorkspace'
import { useMode } from '../context/ModeContext'
import { useRegion } from '../context/RegionContext'
import { addBasemap, BasemapKind, savedBasemap } from '../lib/basemap'
import { THEME } from '../lib/theme'
import { Forecast } from '../lib/forecast'
import { Evidence } from '../types'

interface MineResponse {
  site: string
  name: string
  date_before: string
  date_after: string
  cloud_pct_before: number
  cloud_pct_after: number
  bounds: [[number, number], [number, number]]
  stats: { loss_ha: number; gain_ha: number; no_change_ha: number }
  processing: string
  boundary: GeoJSON.FeatureCollection
  images: { ndvi_before: string; ndvi_after: string; change: string }
  evidence: Evidence
}

type View = 'change' | 'swipe'

// Colours of the change image served by the backend
const CHANGE_SWATCH = { loss: '#B45309', none: '#D9DED9', gain: '#0E7490' }

export function MineRegen() {
  const { mode } = useMode()
  const { siteFor } = useRegion()
  const activeSite = siteFor('mineregen')
  const [data, setData] = useState<MineResponse | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)
  const [view, setView] = useState<View>('swipe')
  const [opacity, setOpacity] = useState(0.85)
  const [split, setSplit] = useState(0.5) // divider position, 0 = left edge, 1 = right edge
  const [basemap, setBasemap] = useState<BasemapKind>(savedBasemap)

  const mapElRef = useRef<HTMLDivElement | null>(null)
  const mapRef = useRef<L.Map | null>(null)
  const basemapRef = useRef<ReturnType<typeof addBasemap> | null>(null)
  const boundaryRef = useRef<L.GeoJSON | null>(null)
  const overlaysRef = useRef<{ before?: L.ImageOverlay; after?: L.ImageOverlay; change?: L.ImageOverlay }>({})
  // The real mapped mine behind the live satellite numbers, drawn on request
  const liveRef = useRef<L.GeoJSON | null>(null)
  const [showLive, setShowLive] = useState(false)

  const pad = () => ({ paddingTopLeft: [window.innerWidth >= 1024 ? 400 : 20, 30] as L.PointTuple, paddingBottomRight: [30, 30] as L.PointTuple })

  const toggleLive = (f: Forecast) => {
    const map = mapRef.current
    if (!map) return
    if (showLive) {
      liveRef.current?.remove()
      liveRef.current = null
      setShowLive(false)
      if (data) map.flyToBounds(data.bounds, { ...pad(), duration: 1.2 })
      return
    }
    if (!f.map?.outline) return
    liveRef.current = L.geoJSON(f.map.outline, {
      style: { color: THEME.land, weight: 2.5, fillColor: THEME.land, fillOpacity: 0.08 },
    })
      .bindTooltip('Real mapped mine: source of the live vegetation numbers', { sticky: true })
      .addTo(map)
    setShowLive(true)
    map.flyToBounds(liveRef.current.getBounds(), { ...pad(), duration: 1.2 })
  }

  useEffect(() => {
    if (!mapElRef.current) return
    const map = L.map(mapElRef.current, { zoomControl: false }).setView([15.14, 76.92], 13)
    L.control.zoom({ position: 'bottomright' }).addTo(map)
    basemapRef.current = addBasemap(map, savedBasemap())
    mapRef.current = map
    return () => {
      map.remove()
      mapRef.current = null
    }
  }, [])

  useEffect(() => basemapRef.current?.set(basemap), [basemap])

  useEffect(() => {
    let cancelled = false
    setError(null)
    setData(null)
    apiFetch<MineResponse>(`/api/mineregen/change?site=${encodeURIComponent(activeSite)}`)
      .then((res) => { if (!cancelled) setData(res) })
      .catch((e) => { if (!cancelled) setError(e.message) })
    return () => { cancelled = true }
  }, [activeSite, reloadKey])

  // Boundary and the three images for this site
  useEffect(() => {
    const map = mapRef.current
    if (!map || !data) return
    boundaryRef.current?.remove()
    Object.values(overlaysRef.current).forEach((o) => o?.remove())
    const img = (k: keyof MineResponse['images']) => L.imageOverlay(`${API_BASE}${data.images[k]}`, data.bounds, { interactive: false })
    overlaysRef.current = { before: img('ndvi_before'), after: img('ndvi_after'), change: img('change') }
    boundaryRef.current = L.geoJSON(data.boundary, { interactive: false, style: { color: THEME.ink, weight: 2, fillOpacity: 0, dashArray: '6 4' } }).addTo(map)
    map.fitBounds(data.bounds, {
      paddingTopLeft: [window.innerWidth >= 1024 ? 400 : 20, 30],
      paddingBottomRight: [30, 30],
    })
  }, [data])

  // Clip the "after" image so only the part right of the divider shows
  const applyClip = useCallback(() => {
    const after = overlaysRef.current.after?.getElement()
    const box = mapElRef.current?.getBoundingClientRect()
    if (!after || !box) return
    if (view !== 'swipe') {
      after.style.clipPath = ''
      return
    }
    const r = after.getBoundingClientRect()
    // The image may be scaled during a zoom, so convert screen pixels to its own pixels
    const scale = after.offsetWidth / (r.width || 1)
    const cut = (box.left + box.width * split - r.left) * scale
    after.style.clipPath = `inset(0 0 0 ${Math.max(0, cut)}px)`
  }, [view, split])

  // Show the right images for the chosen view
  useEffect(() => {
    const map = mapRef.current
    const o = overlaysRef.current
    if (!map || !data || !o.before || !o.after || !o.change) return
    o.before.setOpacity(opacity)
    o.after.setOpacity(opacity)
    o.change.setOpacity(opacity)
    if (view === 'change') {
      o.before.remove()
      o.after.remove()
      o.change.addTo(map)
    } else {
      o.change.remove()
      o.before.addTo(map)
      o.after.addTo(map)
    }
    boundaryRef.current?.bringToFront()
    applyClip()
  }, [data, view, opacity, applyClip])

  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    map.on('move zoom zoomanim viewreset resize', applyClip)
    applyClip()
    return () => {
      map.off('move zoom zoomanim viewreset resize', applyClip)
    }
  }, [applyClip])

  // Dragging the divider
  const onDividerPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault()
    e.stopPropagation()
    const box = mapElRef.current?.getBoundingClientRect()
    if (!box) return
    const target = e.currentTarget
    target.setPointerCapture(e.pointerId)
    const move = (ev: PointerEvent) => setSplit(Math.min(0.98, Math.max(0.02, (ev.clientX - box.left) / box.width)))
    const up = () => {
      target.removeEventListener('pointermove', move)
      target.removeEventListener('pointerup', up)
    }
    target.addEventListener('pointermove', move)
    target.addEventListener('pointerup', up)
  }
  const onDividerKey = (e: React.KeyboardEvent) => {
    const step = e.shiftKey ? 0.1 : 0.02
    if (e.key === 'ArrowLeft') setSplit((s) => Math.max(0.02, s - step))
    else if (e.key === 'ArrowRight') setSplit((s) => Math.min(0.98, s + step))
    else return
    e.preventDefault()
  }

  const yearBefore = data?.date_before.slice(0, 4)
  const yearAfter = data?.date_after.slice(0, 4)

  // The swipe handle belongs to the demo images, so hide it while the real mine is shown
  const overlay = view === 'swipe' && data && !showLive && (
    <div className="pointer-events-none absolute inset-0 z-[5]">
      <div className="absolute inset-y-0 w-px bg-ink/90" style={{ left: `${split * 100}%` }} />
      <div
        role="slider"
        tabIndex={0}
        aria-label={`Divider between ${yearBefore} and ${yearAfter} vegetation`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(split * 100)}
        onPointerDown={onDividerPointerDown}
        onKeyDown={onDividerKey}
        className="pointer-events-auto absolute top-1/2 flex h-10 w-10 -translate-x-1/2 -translate-y-1/2 cursor-ew-resize touch-none items-center justify-center rounded-full border-2 border-ink bg-paper text-sm font-bold text-ink shadow-lg"
        style={{ left: `${split * 100}%` }}
      >
        <span aria-hidden="true">⇆</span>
      </div>
      {/* Year labels on each side of the divider */}
      <span className="absolute top-4 rounded bg-paper/85 px-2 py-0.5 text-xs font-semibold" style={{ right: `calc(${(1 - split) * 100}% + 10px)` }}>
        {yearBefore}
      </span>
      <span className="absolute top-4 rounded bg-paper/85 px-2 py-0.5 text-xs font-semibold" style={{ left: `calc(${split * 100}% + 10px)` }}>
        {yearAfter}
      </span>
    </div>
  )

  const total = data ? data.stats.loss_ha + data.stats.no_change_ha + data.stats.gain_ha : 1

  const panel = (
    <>
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">MineRegen</h1>
          <p className="text-sm text-muted">{data?.name ?? activeSite}</p>
        </div>
        {data && <EvidenceBadge evidence={data.evidence} />}
      </div>
      {data?.evidence.class === 'SYNTHETIC' && <DemoDataLine />}
      <SitePicker module="mineregen" />

      {error && <ErrorState message={error} onRetry={() => setReloadKey((k) => k + 1)} />}
      {!data && !error && <p className="text-sm text-muted">Loading imagery…</p>}

      {data && (
        <>
          <div>
            <div className="flex items-baseline gap-2">
              <span className="readout text-5xl">{data.stats.loss_ha}</span>
              <span className="text-muted">ha lost green cover</span>
            </div>
            <p className="mt-1 text-sm text-muted">
              {mode === 'public'
                ? `Between ${yearBefore} and ${yearAfter}, inside the mine boundary. ${data.stats.gain_ha} ha gained cover.`
                : `NDVI change ${data.date_before} to ${data.date_after} inside the boundary.`}
            </p>
            <div className="mt-3 flex h-2 overflow-hidden rounded-sm" aria-hidden="true">
              <div style={{ width: `${(data.stats.loss_ha / total) * 100}%`, background: CHANGE_SWATCH.loss }} />
              <div style={{ width: `${(data.stats.no_change_ha / total) * 100}%`, background: '#4A453F' }} />
              <div style={{ width: `${(data.stats.gain_ha / total) * 100}%`, background: CHANGE_SWATCH.gain }} />
            </div>
            <dl className="mt-2 grid grid-cols-3 gap-2 text-xs">
              <div><dt className="text-muted">Lost</dt><dd className="font-semibold tabular-nums">{data.stats.loss_ha} ha</dd></div>
              <div><dt className="text-muted">No change</dt><dd className="font-semibold tabular-nums">{data.stats.no_change_ha} ha</dd></div>
              <div><dt className="text-muted">Gained</dt><dd className="font-semibold tabular-nums">{data.stats.gain_ha} ha</dd></div>
            </dl>
          </div>

          <div className="space-y-3 border-t border-line pt-4">
            <div className="inline-flex rounded-md border border-line bg-raised p-0.5" role="group" aria-label="Map view">
              {([['swipe', `Compare ${yearBefore} and ${yearAfter}`], ['change', 'Change only']] as const).map(([k, label]) => (
                <button
                  key={k}
                  type="button"
                  aria-pressed={view === k}
                  onClick={() => setView(k)}
                  className={`rounded px-2.5 py-1 text-xs font-semibold ${view === k ? 'bg-ink text-paper' : 'text-muted hover:text-ink'}`}
                >
                  {label}
                </button>
              ))}
            </div>
            <p className="text-xs text-muted">
              {view === 'swipe'
                ? 'Drag the round handle on the map, or focus it and use the arrow keys. Greener means more vegetation.'
                : 'Orange lost green cover, blue gained it, grey did not change.'}
            </p>
            <label className="flex items-center gap-3 text-sm">
              Image strength
              <input type="range" min={0.2} max={1} step={0.05} value={opacity} onChange={(e) => setOpacity(Number(e.target.value))} className="flex-1" />
            </label>
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-semibold">Background</span>
              <BasemapToggle value={basemap} onChange={setBasemap} />
            </div>
          </div>

          <p className="note">Vegetation coming back does not prove that the soil or groundwater is safe.</p>

          <LiveSatellitePanel
            site="mine-real"
            colour={THEME.land}
            mapLabel="Show the real mine on the map"
            shownOnMap={showLive}
            onToggleMap={toggleLive}
          />

          {mode === 'technical' && (
            <dl className="space-y-1 text-xs text-muted">
              <div><dt className="inline font-semibold text-ink">Before: </dt><dd className="inline">{data.date_before} ({data.cloud_pct_before}% cloud)</dd></div>
              <div><dt className="inline font-semibold text-ink">After: </dt><dd className="inline">{data.date_after} ({data.cloud_pct_after}% cloud)</dd></div>
              <div><dt className="inline font-semibold text-ink">Processing: </dt><dd className="inline">{data.processing}</dd></div>
            </dl>
          )}
          {mode === 'technical' && (
            <p className="text-sm">
              <Link to="/mineregen/labelling" className="link">Help label land cover</Link>
              <span className="text-muted"> for the land-cover model (needs verified labels before it can be trained).</span>
            </p>
          )}
        </>
      )}
    </>
  )

  return <MapWorkspace mapRef={mapElRef} panel={panel} overlay={overlay || undefined} />
}
