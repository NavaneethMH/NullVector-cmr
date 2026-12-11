import { useEffect, useRef, useState } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { API_BASE, apiFetch } from '../api/client'
import { EvidenceBadge } from '../components/EvidenceBadge'
import { ErrorState, LoadingState } from '../components/States'
import { SyntheticBanner } from '../components/SyntheticBanner'
import { useMode } from '../context/ModeContext'
import { useRegion } from '../context/RegionContext'
import { SitePicker } from '../components/SitePicker'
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

type LayerKey = 'ndvi_before' | 'ndvi_after' | 'change'

export function MineRegen() {
  const { mode } = useMode()
  const { siteFor } = useRegion()
  const activeSite = siteFor('mineregen')
  const [data, setData] = useState<MineResponse | null>(null)
  const [layer, setLayer] = useState<LayerKey>('change')
  const [opacity, setOpacity] = useState<number>(0.8)
  const [error, setError] = useState<string | null>(null)

  const mapRef = useRef<L.Map | null>(null)
  const mapElRef = useRef<HTMLDivElement | null>(null)
  const overlayRef = useRef<L.ImageOverlay | null>(null)

  // Bumping this number re-runs the loading effect (used by "Try again")
  const [reloadKey, setReloadKey] = useState(0)
  const load = () => setReloadKey((k) => k + 1)

  // Load the selected site, again whenever the site changes
  useEffect(() => {
    let cancelled = false // ignore the answer if the user has already switched site
    setError(null)
    setData(null)
    apiFetch<MineResponse>(`/api/mineregen/change?site=${encodeURIComponent(activeSite)}`)
      .then((res) => { if (!cancelled) setData(res) })
      .catch((e) => { if (!cancelled) setError(e.message) })
    return () => { cancelled = true }
  }, [activeSite, reloadKey])

  useEffect(() => {
    if (!data || !mapElRef.current || mapRef.current) return
    const map = L.map(mapElRef.current).fitBounds(data.bounds)
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
    }).addTo(map)

    L.geoJSON(data.boundary, {
      style: { color: '#1B2622', weight: 2, fillOpacity: 0 },
    }).addTo(map)

    mapRef.current = map
    return () => {
      map.remove()
      mapRef.current = null
    }
  }, [data])

  useEffect(() => {
    const map = mapRef.current
    if (!map || !data) return
    if (overlayRef.current) {
      overlayRef.current.remove()
    }
    const imgUrl = `${API_BASE}${data.images[layer]}`
    overlayRef.current = L.imageOverlay(imgUrl, data.bounds, { opacity }).addTo(map)
  }, [data, layer, opacity])

  if (error) return <div className="max-w-7xl mx-auto p-4"><ErrorState message={error} onRetry={load} /></div>
  if (!data) return <div className="max-w-7xl mx-auto p-4"><LoadingState /></div>

  return (
    <div>
      <SyntheticBanner show={data.evidence.class === 'SYNTHETIC'} />
      <div className="max-w-7xl mx-auto px-4 py-6 sm:px-6 grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-7 space-y-3">
          <div ref={mapElRef} className="w-full h-[400px] rounded-md border border-line z-10" />
          <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
            <div className="flex items-center gap-3">
              {(['ndvi_before', 'ndvi_after', 'change'] as LayerKey[]).map((k) => (
                <label key={k} className="inline-flex items-center gap-1 cursor-pointer font-medium">
                  <input type="radio" name="layer" checked={layer === k} onChange={() => setLayer(k)} />
                  {k === 'ndvi_before' ? 'Vegetation before' : k === 'ndvi_after' ? 'Vegetation after' : 'Change'}
                </label>
              ))}
            </div>
            <label className="inline-flex items-center gap-2">
              Overlay strength
              <input type="range" min={0.1} max={1} step={0.1} value={opacity} onChange={(e) => setOpacity(Number(e.target.value))} />
            </label>
          </div>
        </div>

        <div className="lg:col-span-5 panel p-5 space-y-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h1 className="text-2xl font-bold">MineRegen</h1>
              <p className="text-sm text-muted">{data.name}</p>
            </div>
            <EvidenceBadge evidence={data.evidence} />
          </div>

          <SitePicker module="mineregen" />

          <p className="text-sm text-muted">
            {mode === 'public'
              ? `About ${data.stats.loss_ha} hectares lost green cover between ${data.date_before.slice(0, 4)} and ${data.date_after.slice(0, 4)}, while ${data.stats.gain_ha} hectares gained cover.`
              : `NDVI change from ${data.date_before} to ${data.date_after} inside the mine boundary.`}
          </p>

          <dl className="divide-y divide-line border-y border-line text-sm">
            {[
              { label: 'Lost green cover', value: data.stats.loss_ha, swatch: '#B45309' },
              { label: 'No change', value: data.stats.no_change_ha, swatch: '#D9DED9' },
              { label: 'Gained green cover', value: data.stats.gain_ha, swatch: '#0E7490' },
            ].map((row) => (
              <div key={row.label} className="flex justify-between py-2">
                <dt className="inline-flex items-center gap-2">
                  {/* Swatch colours match the change-map image */}
                  <span className="h-3 w-3 rounded-sm" style={{ background: row.swatch }} aria-hidden="true" />
                  {row.label}
                </dt>
                <dd className="tabular-nums font-semibold">{row.value} ha</dd>
              </div>
            ))}
          </dl>

          <div className="note">
            Vegetation recovery does <strong>not</strong> prove that soil or groundwater is safe.
          </div>

          {mode === 'technical' && (
            <div className="note space-y-1">
              <div><span className="font-semibold text-ink">Before:</span> {data.date_before} ({data.cloud_pct_before}% cloud)</div>
              <div><span className="font-semibold text-ink">After:</span> {data.date_after} ({data.cloud_pct_after}% cloud)</div>
              <div><span className="font-semibold text-ink">Processing:</span> {data.processing}</div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
