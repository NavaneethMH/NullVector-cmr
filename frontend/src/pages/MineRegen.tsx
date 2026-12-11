import { useEffect, useRef, useState } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { API_BASE, apiFetch } from '../api/client'
import { EvidenceBadge } from '../components/EvidenceBadge'
import { ErrorState, LoadingState } from '../components/States'
import { SyntheticBanner } from '../components/SyntheticBanner'
import { useMode } from '../context/ModeContext'
import { useRegion } from '../context/RegionContext'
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
  const { sites, selectedSiteId } = useRegion()
  const activeSite = sites.find((s) => s.id === selectedSiteId && s.module === 'mineregen')?.id || 'mine-1'
  const [data, setData] = useState<MineResponse | null>(null)
  const [layer, setLayer] = useState<LayerKey>('change')
  const [opacity, setOpacity] = useState<number>(0.8)
  const [error, setError] = useState<string | null>(null)

  const mapRef = useRef<L.Map | null>(null)
  const mapElRef = useRef<HTMLDivElement | null>(null)
  const overlayRef = useRef<L.ImageOverlay | null>(null)

  const load = () => {
    setError(null)
    apiFetch<MineResponse>('/api/mineregen/change?site=mine-1')
      .then(setData)
      .catch((e) => setError(e.message))
  }

  useEffect(() => { load() }, [])

  useEffect(() => {
    if (!data || !mapElRef.current || mapRef.current) return
    const map = L.map(mapElRef.current).fitBounds(data.bounds)
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
    }).addTo(map)

    L.geoJSON(data.boundary, {
      style: { color: '#111827', weight: 2, fillOpacity: 0 },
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
      <div className="max-w-7xl mx-auto p-4 grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-7 space-y-3">
          <div ref={mapElRef} className="w-full h-[400px] rounded-xl border border-slate-200 z-10" />
          <div className="bg-white p-3 rounded-lg border border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-3">
              {(['ndvi_before', 'ndvi_after', 'change'] as LayerKey[]).map((k) => (
                <label key={k} className="inline-flex items-center gap-1 cursor-pointer font-medium">
                  <input type="radio" name="layer" checked={layer === k} onChange={() => setLayer(k)} />
                  {k === 'ndvi_before' ? 'NDVI Before' : k === 'ndvi_after' ? 'NDVI After' : 'Change Map'}
                </label>
              ))}
            </div>
            <label className="inline-flex items-center gap-2">
              Opacity:
              <input type="range" min={0.1} max={1} step={0.1} value={opacity} onChange={(e) => setOpacity(Number(e.target.value))} />
            </label>
          </div>
        </div>

        <div className="lg:col-span-5 bg-white rounded-xl border border-slate-200 p-4 space-y-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h1 className="text-xl font-bold text-slate-900">MineRegen</h1>
              <p className="text-xs text-slate-500">{data.name}</p>
            </div>
            <EvidenceBadge evidence={data.evidence} />
          </div>

          <p className="text-sm text-slate-700">
            {mode === 'public'
              ? `About ${data.stats.loss_ha} hectares lost green cover between ${data.date_before.slice(0, 4)} and ${data.date_after.slice(0, 4)}, while ${data.stats.gain_ha} hectares gained cover.`
              : `NDVI change (${data.date_before} → ${data.date_after}) inside mine boundary.`}
          </p>

          <div className="space-y-2 text-xs">
            <div className="flex justify-between">
              <span className="font-semibold" style={{ color: '#B45309' }}>Loss</span>
              <span className="tabular-nums font-semibold">{data.stats.loss_ha} ha</span>
            </div>
            <div className="flex justify-between">
              <span className="font-semibold text-slate-600">No change</span>
              <span className="tabular-nums font-semibold">{data.stats.no_change_ha} ha</span>
            </div>
            <div className="flex justify-between">
              <span className="font-semibold" style={{ color: '#0E7490' }}>Gain</span>
              <span className="tabular-nums font-semibold">{data.stats.gain_ha} ha</span>
            </div>
          </div>

          <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700">
            Vegetation recovery does <strong>not</strong> prove that soil or groundwater is safe.
          </div>

          {mode === 'technical' && (
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700 space-y-1">
              <div><span className="font-semibold">Before:</span> {data.date_before} (Cloud: {data.cloud_pct_before}%)</div>
              <div><span className="font-semibold">After:</span> {data.date_after} (Cloud: {data.cloud_pct_after}%)</div>
              <div><span className="font-semibold">Processing:</span> {data.processing}</div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
