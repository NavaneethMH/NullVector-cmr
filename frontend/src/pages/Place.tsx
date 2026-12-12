import { useCallback, useEffect, useRef, useState } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { apiFetch } from '../api/client'
import { addBasemap, savedBasemap } from '../lib/basemap'
import { AXIS_TICK, THEME, TOOLTIP_STYLE } from '../lib/theme'

interface Reading { date: string; value: number; clear_fraction: number }
interface FastReport {
  location: { lat: number; lon: number }
  imagery: { item: string; date: string; cloud_pct: number; tiles: string; source: string } | null
  vegetation: { area: string; note: string; recent: Reading | null; year_ago: Reading | null; change: number | null; series: Reading[] }
  groundwater: { available: false; reason: string }
  future: { available: false; reason: string }
  limitations: string[]
}
interface Methane {
  available: boolean
  reason?: string
  window_days?: number
  days_with_a_reading?: number
  site_ppb?: number
  regional_ppb?: number
  local_excess_ppb?: number
  readings?: { date: string; site_ppb: number; background_ppb: number }[]
  note?: string
}

type View = 'past' | 'present' | 'future'
const fmtDay = (d: string) => new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })

export function Place() {
  const mapEl = useRef<HTMLDivElement | null>(null)
  const mapRef = useRef<L.Map | null>(null)
  const layers = useRef<L.Layer[]>([])
  const [point, setPoint] = useState<{ lat: number; lon: number } | null>(null)
  const [report, setReport] = useState<FastReport | null>(null)
  const [methane, setMethane] = useState<Methane | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [locating, setLocating] = useState(false)
  const [view, setView] = useState<View>('present')

  // A world map; clicking anywhere checks that place
  useEffect(() => {
    if (!mapEl.current) return
    const map = L.map(mapEl.current, { zoomControl: true, worldCopyJump: true }).setView([20, 78], 4)
    addBasemap(map, savedBasemap())
    map.on('click', (e: L.LeafletMouseEvent) => setPoint({ lat: round(e.latlng.lat), lon: round(e.latlng.lng) }))
    mapRef.current = map
    return () => {
      map.remove()
      mapRef.current = null
    }
  }, [])

  const useMyLocation = () => {
    if (!navigator.geolocation) {
      setError('This browser cannot share its location. Click the map instead.')
      return
    }
    setLocating(true)
    setError(null)
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false)
        setPoint({ lat: round(pos.coords.latitude), lon: round(pos.coords.longitude) })
      },
      () => {
        setLocating(false)
        setError('Your location could not be read (permission refused or unavailable). Click the map instead.')
      },
      { enableHighAccuracy: false, timeout: 15000 },
    )
  }

  // Fetch the fast parts first, then methane, which takes much longer
  const load = useCallback((p: { lat: number; lon: number }) => {
    setReport(null)
    setMethane(null)
    setError(null)
    setLoading(true)
    const q = `lat=${p.lat}&lon=${p.lon}`
    apiFetch<FastReport>(`/api/place?${q}&parts=imagery,vegetation`)
      .then(setReport)
      .catch((e: Error) => setError(`The satellite data could not be read. ${e.message}`))
      .finally(() => setLoading(false))
    apiFetch<{ methane: Methane }>(`/api/place?${q}&parts=methane`)
      .then((r) => setMethane(r.methane))
      .catch(() => setMethane({ available: false, reason: 'The methane service did not answer. Try again later.' }))
  }, [])

  useEffect(() => {
    if (point) load(point)
  }, [point, load])

  // Show the point, the 1 km box, and the latest real image on the map
  useEffect(() => {
    const map = mapRef.current
    if (!map || !point) return
    layers.current.forEach((l) => l.remove())
    const d = 0.0045
    layers.current = [
      L.rectangle([[point.lat - d, point.lon - d], [point.lat + d, point.lon + d]], { color: THEME.warn, weight: 2, fill: false }).addTo(map),
    ]
    if (report?.imagery) {
      layers.current.unshift(
        L.tileLayer(report.imagery.tiles, { maxZoom: 18, attribution: `Sentinel-2 ${report.imagery.date}, ${report.imagery.source}` }).addTo(map),
      )
    }
    map.setView([point.lat, point.lon], Math.max(map.getZoom(), 14))
  }, [point, report])

  const veg = report?.vegetation
  const fmt = (v: number | null | undefined, digits = 3) => (v == null ? 'n/a' : v.toFixed(digits))

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6">
      <header className="max-w-3xl space-y-2">
        <h1 className="text-3xl font-bold">Check a place</h1>
        <p className="text-muted">
          Use your location or click anywhere on the map. TerraSentinel reads the latest real satellite data for that
          spot: a recent image, how green or bare the land is, and methane in the area.
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" className="btn-primary" onClick={useMyLocation} disabled={locating}>
            {locating ? 'Finding you…' : 'Use my location'}
          </button>
          {point && <span className="text-sm text-muted">Checking {point.lat}, {point.lon}</span>}
        </div>
      </header>

      {error && <p role="alert" className="note text-sm text-danger">{error}</p>}

      <div className="grid gap-6 lg:grid-cols-[1fr_380px]">
        <div className="space-y-2">
          <div className="relative h-[460px] overflow-hidden rounded-md border border-line">
            <div id="place-map" ref={mapEl} className="absolute inset-0" />
          </div>
          <p className="text-sm text-muted" role="status">
            {report?.imagery
              ? `Latest clear image: ${fmtDay(report.imagery.date)} (${report.imagery.cloud_pct}% cloud in the scene). The yellow square is the 1 km area measured.`
              : loading
                ? 'Reading the satellites…'
                : point && report
                  ? 'No clear image in the last four months.'
                  : 'Click the map to choose a place.'}
          </p>
        </div>

        <aside className="space-y-4">
          {point && (
            <div className="inline-flex rounded-md border border-line bg-surface p-0.5" role="group" aria-label="Time to show">
              {(['past', 'present', 'future'] as const).map((v) => (
                <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)}
                  className={`rounded px-3 py-1 text-sm font-semibold ${view === v ? 'bg-ink text-paper' : 'text-muted hover:text-ink'}`}>
                  {v[0].toUpperCase() + v.slice(1)}
                </button>
              ))}
            </div>
          )}

          {view === 'future' && report && <p className="panel p-4 text-sm text-muted">{report.future.reason}</p>}

          {report && view !== 'future' && veg && (
            <section className="panel space-y-2 p-4 text-sm" aria-labelledby="h-land">
              <h2 id="h-land" className="font-bold">Land and vegetation</h2>
              {view === 'present' ? (
                veg.recent ? (
                  <>
                    <p className="text-muted">Vegetation index (NDVI), {veg.area}:</p>
                    <dl className="grid grid-cols-2 gap-2">
                      <div><dt className="text-xs text-muted">{fmtDay(veg.recent.date)}</dt><dd className="readout text-2xl font-bold">{fmt(veg.recent.value, 2)}</dd></div>
                      <div><dt className="text-xs text-muted">{veg.year_ago ? fmtDay(veg.year_ago.date) : 'A year earlier'}</dt><dd className="readout text-2xl font-bold">{veg.year_ago ? fmt(veg.year_ago.value, 2) : 'no clear pass'}</dd></div>
                    </dl>
                    {veg.change != null && (
                      <p>{veg.change > 0.05 ? 'Greener than a year ago.' : veg.change < -0.05 ? 'Less green than a year ago: possible clearing or drying.' : 'About the same as a year ago.'}</p>
                    )}
                  </>
                ) : (
                  <p className="text-muted">No clear view of this spot in the past year (cloud).</p>
                )
              ) : (
                <>
                  <p className="text-muted">Past year, one value per month (cloudy months left out).</p>
                  <div className="h-32">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={veg.series}>
                        <XAxis dataKey="date" tickFormatter={(d) => fmtDay(d).slice(3)} tick={AXIS_TICK} minTickGap={24} />
                        <YAxis domain={[-0.1, 1]} hide />
                        <Tooltip contentStyle={TOOLTIP_STYLE} labelFormatter={(d) => fmtDay(String(d))} formatter={(v) => [fmt(Number(v), 2), 'NDVI']} />
                        <Line dataKey="value" stroke={THEME.land} strokeWidth={2} dot={{ r: 2 }} isAnimationActive={false} />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                </>
              )}
              <p className="text-xs text-muted">{veg.note}</p>
            </section>
          )}

          {point && view !== 'future' && (
            <section className="panel space-y-2 p-4 text-sm" aria-labelledby="h-methane">
              <h2 id="h-methane" className="font-bold">Methane in the area</h2>
              {!methane ? (
                <p className="text-muted">Reading Sentinel-5P passes from the last 30 days. This can take up to a minute…</p>
              ) : !methane.available ? (
                <p className="text-muted">{methane.reason}</p>
              ) : view === 'present' ? (
                <>
                  <p>{methane.days_with_a_reading} {methane.days_with_a_reading === 1 ? 'day' : 'days'} with a reading in the last {methane.window_days} days.</p>
                  <dl className="grid grid-cols-2 gap-2">
                    <div><dt className="text-xs text-muted">Here</dt><dd className="readout text-2xl font-bold">{fmt(methane.site_ppb, 0)}<span className="text-xs font-normal text-muted"> ppb</span></dd></div>
                    <div><dt className="text-xs text-muted">Surrounding region</dt><dd className="readout text-2xl font-bold">{fmt(methane.regional_ppb, 0)}<span className="text-xs font-normal text-muted"> ppb</span></dd></div>
                  </dl>
                  <p>
                    {(methane.local_excess_ppb ?? 0) >= 0 ? '+' : ''}{fmt(methane.local_excess_ppb, 1)} ppb compared with the region.{' '}
                    {(methane.days_with_a_reading ?? 0) < 3 ? 'Too few readings to draw a conclusion.' : ''}
                  </p>
                </>
              ) : (
                <ul className="space-y-1 text-xs text-muted tabular-nums">
                  {(methane.readings ?? []).map((r) => (
                    <li key={r.date}>{fmtDay(r.date)}: {r.site_ppb.toFixed(0)} ppb here, {r.background_ppb.toFixed(0)} ppb region</li>
                  ))}
                </ul>
              )}
              {methane?.note && <p className="text-xs text-muted">{methane.note}</p>}
            </section>
          )}

          {report && (
            <section className="panel space-y-1 p-4 text-sm" aria-labelledby="h-gw">
              <h2 id="h-gw" className="font-bold">Groundwater</h2>
              <p className="text-muted">{report.groundwater.reason}</p>
            </section>
          )}

          {report && (
            <ul className="list-disc space-y-1 pl-5 text-xs text-muted">
              {report.limitations.map((l) => <li key={l}>{l}</li>)}
            </ul>
          )}
        </aside>
      </div>
    </div>
  )
}

const round = (v: number) => Math.round(v * 10000) / 10000
