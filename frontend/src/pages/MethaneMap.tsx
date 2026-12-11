import { useEffect, useMemo, useRef, useState } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { Pause, Play } from 'lucide-react'
import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { apiFetch } from '../api/client'
import { EvidenceBadge } from '../components/EvidenceBadge'
import { ErrorState } from '../components/States'
import { LiveSatellitePanel } from '../components/LiveSatellitePanel'
import { SitePicker } from '../components/SitePicker'
import { BasemapToggle, DemoDataLine, MapWorkspace } from '../components/workspace/MapWorkspace'
import { useMode } from '../context/ModeContext'
import { useRegion } from '../context/RegionContext'
import { addBasemap, BasemapKind, savedBasemap } from '../lib/basemap'
import { prefersReducedMotion } from '../lib/motion'
import { AXIS_TICK, THEME, TOOLTIP_STYLE } from '../lib/theme'
import { Evidence } from '../types'
import { Forecast } from '../lib/forecast'

interface MethanePoint {
  date: string
  xch4_ppb: number
  qa_value: number
  z_score: number | null
  anomaly: boolean
}

interface MethaneResponse {
  site: string
  name: string
  valid_days: number
  total_days: number
  anomaly_count: number
  sufficient_data: boolean
  method: { name: string; window_days: number; z_threshold: number }
  series: MethanePoint[]
  site_geojson: GeoJSON.FeatureCollection
  evidence: Evidence
}

const fmtDate = (d: string) => new Date(d + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })

export function MethaneMap() {
  const { mode } = useMode()
  const { siteFor } = useRegion()
  const activeSite = siteFor('methanemap')
  const [data, setData] = useState<MethaneResponse | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)
  const [dayIdx, setDayIdx] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [basemap, setBasemap] = useState<BasemapKind>(savedBasemap)

  const mapElRef = useRef<HTMLDivElement | null>(null)
  const mapRef = useRef<L.Map | null>(null)
  const basemapRef = useRef<ReturnType<typeof addBasemap> | null>(null)
  const siteLayerRef = useRef<L.GeoJSON | null>(null)
  const pixelRef = useRef<L.Path | null>(null)
  // The area the live landfill readings come from, drawn on request
  const liveRef = useRef<L.LayerGroup | null>(null)
  const [showLive, setShowLive] = useState(false)

  const toggleLive = (f: Forecast) => {
    const map = mapRef.current
    if (!map) return
    const pad = { paddingTopLeft: [window.innerWidth >= 1024 ? 400 : 20, 30] as L.PointTuple, paddingBottomRight: [30, window.innerWidth >= 1024 ? 300 : 30] as L.PointTuple }
    if (showLive) {
      liveRef.current?.remove()
      liveRef.current = null
      setShowLive(false)
      if (siteLayerRef.current) map.flyToBounds(siteLayerRef.current.getBounds(), { ...pad, duration: 1.2 })
      return
    }
    if (!f.map?.point) return
    const centre = L.latLng(f.map.point[0], f.map.point[1])
    const circle = L.circle(centre, {
      radius: (f.map.site_km ?? 7) * 1000,
      color: THEME.methane, weight: 2, dashArray: '6 4', fillColor: THEME.methane, fillOpacity: 0.06,
    }).bindTooltip(`Live landfill readings: satellite pixels within ${f.map.site_km ?? 7} km`, { sticky: true })
    liveRef.current = L.layerGroup([circle]).addTo(map)
    setShowLive(true)
    map.flyToBounds(circle.getBounds(), { ...pad, duration: 1.2 })
  }

  useEffect(() => {
    if (!mapElRef.current) return
    const map = L.map(mapElRef.current, { zoomControl: false }).setView([13.1, 77.65], 11)
    L.control.zoom({ position: 'topright' }).addTo(map)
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
    setPlaying(false)
    apiFetch<MethaneResponse>(`/api/methanemap/series?site=${encodeURIComponent(activeSite)}`)
      .then((res) => {
        if (cancelled) return
        setData(res)
        // Start on the most recent flagged day, or the last day if none
        const lastFlag = res.series.map((p) => p.anomaly).lastIndexOf(true)
        setDayIdx(lastFlag >= 0 ? lastFlag : res.series.length - 1)
      })
      .catch((e) => { if (!cancelled) setError(e.message) })
    return () => { cancelled = true }
  }, [activeSite, reloadKey])

  // Landfill point and satellite pixel
  useEffect(() => {
    const map = mapRef.current
    if (!map || !data) return
    siteLayerRef.current?.remove()
    pixelRef.current = null
    siteLayerRef.current = L.geoJSON(data.site_geojson, {
      // Leaflet applies this style to the point's circle too, so style each feature by its role
      style: (f) =>
        f?.properties?.role === 'landfill_point'
          ? { radius: 7, color: THEME.paper, weight: 2, fillColor: THEME.ink, fillOpacity: 1 }
          : { color: THEME.methane, weight: 2, fillColor: THEME.methane, fillOpacity: 0.2 },
      pointToLayer: (_, latlng) => L.circleMarker(latlng).bindTooltip('Landfill', { direction: 'top', offset: [0, -8] }),
      onEachFeature: (f, layer) => {
        if (f.properties?.role === 'satellite_pixel') {
          pixelRef.current = layer as L.Path
          layer.bindTooltip('One satellite pixel, about 5.5 × 7 km', { sticky: true })
        }
      },
    }).addTo(map)
    // Keep the landfill dot above the pixel's fill
    siteLayerRef.current.eachLayer((l) => {
      if (l instanceof L.CircleMarker) l.bringToFront()
    })
    map.fitBounds(siteLayerRef.current.getBounds(), {
      paddingTopLeft: [window.innerWidth >= 1024 ? 400 : 20, 30],
      paddingBottomRight: [30, window.innerWidth >= 1024 ? 300 : 30],
    })
  }, [data])

  const range = useMemo(() => {
    const v = data?.series.map((p) => p.xch4_ppb) ?? [0]
    return { min: Math.min(...v), max: Math.max(...v) }
  }, [data])

  const day = data?.series[dayIdx]

  // The pixel's colour follows the chosen day: brighter for higher methane, red when flagged
  useEffect(() => {
    if (!pixelRef.current || !day) return
    const t = (day.xch4_ppb - range.min) / (range.max - range.min || 1)
    pixelRef.current.setStyle({
      fillColor: day.anomaly ? THEME.danger : THEME.methane,
      color: day.anomaly ? THEME.danger : THEME.methane,
      fillOpacity: 0.08 + t * 0.3,
    })
  }, [day, range])

  // Play through the days, a few per second. Only runs when the person presses play.
  useEffect(() => {
    if (!playing || !data) return
    const id = window.setInterval(() => {
      setDayIdx((i) => {
        if (i >= data.series.length - 1) {
          setPlaying(false)
          return i
        }
        return i + 1
      })
    }, prefersReducedMotion() ? 900 : 260)
    return () => window.clearInterval(id)
  }, [playing, data])

  const flaggedDays = data?.series.map((p, i) => ({ p, i })).filter(({ p }) => p.anomaly) ?? []

  const panel = (
    <>
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">MethaneMap</h1>
          <p className="text-sm text-muted">{data?.name ?? activeSite}</p>
        </div>
        {data && <EvidenceBadge evidence={data.evidence} />}
      </div>
      {data?.evidence.class === 'SYNTHETIC' && <DemoDataLine />}
      <SitePicker module="methanemap" />

      {error && <ErrorState message={error} onRetry={() => setReloadKey((k) => k + 1)} />}
      {!data && !error && <p className="text-sm text-muted">Loading readings…</p>}

      {data && (
        <>
          <div>
            <div className="flex items-baseline gap-2">
              <span className="readout text-5xl">{data.anomaly_count}</span>
              <span className="text-muted">of {data.valid_days} measured days flagged</span>
            </div>
            <p className="mt-2 text-sm text-muted">
              {mode === 'public'
                ? 'A flagged day had much more methane than the weeks before it. It is a reason to check the site, not proof of a leak.'
                : `${data.method.name}: flagged when z > ${data.method.z_threshold} against the previous ${data.method.window_days} days (at least ${(data.method as { min_window_points?: number }).min_window_points ?? 10} readings).`}
            </p>
          </div>

          {!data.sufficient_data && (
            <p className="rounded border border-warn/30 bg-warn/10 px-3 py-2 text-sm text-warn">
              Too few satellite readings ({data.valid_days} valid days) for a reliable trend.
            </p>
          )}

          {flaggedDays.length > 0 && (
            <div>
              <h2 className="mb-1 text-sm font-semibold">Flagged days</h2>
              <ul className="flex flex-wrap gap-1.5">
                {flaggedDays.map(({ p, i }) => (
                  <li key={p.date}>
                    <button
                      type="button"
                      onClick={() => { setPlaying(false); setDayIdx(i) }}
                      aria-pressed={i === dayIdx}
                      className={`rounded-full border px-2.5 py-1 text-xs font-medium ${i === dayIdx ? 'border-danger bg-danger/15 text-ink' : 'border-line text-muted hover:border-ink/40 hover:text-ink'}`}
                    >
                      {fmtDate(p.date)}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="flex items-center justify-between gap-2 border-t border-line pt-4">
            <span className="text-sm font-semibold">Background</span>
            <BasemapToggle value={basemap} onChange={setBasemap} />
          </div>

          <LiveSatellitePanel
            site="landfill-real"
            colour={THEME.methane}
            mapLabel="Show where live readings come from"
            shownOnMap={showLive}
            onToggleMap={toggleLive}
          />

          <p className="note">
            The white dot is the landfill. The shaded box is one satellite pixel, about 5.5 × 7 km: the smallest area the satellite can tell apart, so a flag points to an area, not a single source.
          </p>

          {mode === 'technical' && <p className="text-xs text-muted">Limitations: {data.evidence.limitations}</p>}
        </>
      )}
    </>
  )

  const bottom = data && day && (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
        <button
          type="button"
          onClick={() => {
            if (dayIdx >= data.series.length - 1) setDayIdx(0)
            setPlaying((p) => !p)
          }}
          className="btn-secondary px-3 py-1.5"
          aria-label={playing ? 'Pause' : 'Play through the days'}
        >
          {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
          {playing ? 'Pause' : 'Play'}
        </button>
        <div aria-live="polite" className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
          <span className="font-semibold">{fmtDate(day.date)}</span>
          <span><span className="readout text-2xl">{day.xch4_ppb.toFixed(1)}</span> <span className="text-sm text-muted">ppb methane</span></span>
          {mode === 'technical' && (
            <span className="text-sm text-muted tabular-nums">z {day.z_score === null ? 'not enough history' : day.z_score.toFixed(2)}, QA {day.qa_value}</span>
          )}
          {day.anomaly && <span className="text-sm font-semibold text-danger">Flagged</span>}
        </div>
      </div>

      <div className="h-36 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart
            data={data.series}
            margin={{ top: 6, right: 8, bottom: 0, left: 0 }}
            onClick={(s) => {
              const i = Number(s?.activeTooltipIndex)
              if (Number.isFinite(i)) { setPlaying(false); setDayIdx(i) }
            }}
            style={{ cursor: 'pointer' }}
          >
            <CartesianGrid stroke={THEME.grid} vertical={false} />
            <XAxis dataKey="date" tickFormatter={(d: string) => d.slice(5)} tick={AXIS_TICK} tickLine={false} axisLine={{ stroke: THEME.line }} minTickGap={28} />
            <YAxis domain={['auto', 'auto']} tick={AXIS_TICK} tickLine={false} axisLine={false} width={44} />
            <Tooltip contentStyle={TOOLTIP_STYLE} labelFormatter={(d) => fmtDate(String(d))} formatter={(v) => [`${v} ppb`, 'Methane']} />
            <ReferenceLine x={day.date} stroke={THEME.ink} strokeDasharray="3 3" />
            <Line
              type="linear"
              dataKey="xch4_ppb"
              stroke={THEME.methane}
              strokeWidth={1.5}
              isAnimationActive={false}
              dot={(props: { cx?: number; cy?: number; payload?: MethanePoint }) => {
                const { cx, cy, payload } = props
                if (cx === undefined || cy === undefined || !payload) return <g />
                if (!payload.anomaly) return <circle key={payload.date} cx={cx} cy={cy} r={2} fill={THEME.methane} />
                return <polygon key={payload.date} points={`${cx},${cy - 6} ${cx - 5},${cy + 4} ${cx + 5},${cy + 4}`} fill={THEME.danger} />
              }}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>

      <label className="block">
        <span className="sr-only">Choose a day</span>
        <input
          type="range"
          min={0}
          max={data.series.length - 1}
          value={dayIdx}
          onChange={(e) => { setPlaying(false); setDayIdx(Number(e.target.value)) }}
          className="w-full"
          aria-valuetext={`${fmtDate(day.date)}, ${day.xch4_ppb} ppb${day.anomaly ? ', flagged' : ''}`}
        />
      </label>
      <p className="text-xs text-muted">Triangles mark flagged days. Click the chart or drag the slider to see a day on the map.</p>
    </div>
  )

  return <MapWorkspace mapRef={mapElRef} panel={panel} bottom={bottom || undefined} />
}
