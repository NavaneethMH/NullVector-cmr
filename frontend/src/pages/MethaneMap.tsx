import { useEffect, useRef, useState } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { apiFetch } from '../api/client'
import { EvidenceBadge } from '../components/EvidenceBadge'
import { ErrorState, LoadingState } from '../components/States'
import { SyntheticBanner } from '../components/SyntheticBanner'
import { useMode } from '../context/ModeContext'
import { useRegion } from '../context/RegionContext'
import { Evidence } from '../types'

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

export function MethaneMap() {
  const { mode } = useMode()
  const { sites, selectedSiteId } = useRegion()
  const activeSite = sites.find((s) => s.id === selectedSiteId && s.module === 'methanemap')?.id || 'methane-1'
  const [data, setData] = useState<MethaneResponse | null>(null)
  const [error, setError] = useState<string | null>(null)
  const mapRef = useRef<L.Map | null>(null)
  const mapElRef = useRef<HTMLDivElement | null>(null)

  const load = () => {
    setError(null)
    apiFetch<MethaneResponse>('/api/methanemap/series?site=methane-1')
      .then(setData)
      .catch((e) => setError(e.message))
  }

  useEffect(() => { load() }, [])

  useEffect(() => {
    if (!data || !mapElRef.current || mapRef.current) return
    const map = L.map(mapElRef.current).setView([13.1005, 77.6512], 12)
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
    }).addTo(map)

    L.geoJSON(data.site_geojson, {
      style: { color: '#0F766E', weight: 2, fillOpacity: 0.15 },
      pointToLayer: (_, latlng) => L.circleMarker(latlng, { radius: 7, color: '#B91C1C', fillColor: '#B91C1C', fillOpacity: 0.9 }),
    }).addTo(map)

    mapRef.current = map
    return () => {
      map.remove()
      mapRef.current = null
    }
  }, [data])

  if (error) return <div className="max-w-7xl mx-auto p-4"><ErrorState message={error} onRetry={load} /></div>
  if (!data) return <div className="max-w-7xl mx-auto p-4"><LoadingState /></div>

  return (
    <div>
      <SyntheticBanner show={data.evidence.class === 'SYNTHETIC'} />
      <div className="max-w-7xl mx-auto p-4 grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-5 space-y-3">
          <div ref={mapElRef} className="w-full h-[380px] rounded-xl border border-slate-200 z-10" />
          <div className="p-3 rounded-lg bg-white border border-slate-200 text-xs text-slate-600">
            Red marker: landfill location. Teal box: ~5.5 × 7 km satellite pixel footprint.
          </div>
        </div>

        <div className="lg:col-span-7 bg-white rounded-xl border border-slate-200 p-4 space-y-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h1 className="text-xl font-bold text-slate-900">MethaneMap</h1>
              <p className="text-xs text-slate-500">{data.name}</p>
            </div>
            <EvidenceBadge evidence={data.evidence} />
          </div>

          {!data.sufficient_data && (
            <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900">
              Too few satellite observations ({data.valid_days} valid days) for a reliable trend.
            </div>
          )}

          <p className="text-sm text-slate-700">
            {mode === 'public'
              ? `Unusual methane levels were seen on ${data.anomaly_count} days out of ${data.valid_days} measured. This is a signal to investigate, not proof of a leak.`
              : `Detected ${data.anomaly_count} potential anomaly days out of ${data.valid_days} valid observation days (${data.total_days}-day period).`}
          </p>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={data.series}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                <YAxis domain={['auto', 'auto']} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Line
                  type="monotone"
                  dataKey="xch4_ppb"
                  stroke="#374151"
                  strokeWidth={2}
                  dot={(props: { cx?: number; cy?: number; payload?: MethanePoint }) => {
                    if (!props.payload?.anomaly || props.cx === undefined || props.cy === undefined) {
                      return <circle key={props.payload?.date} cx={props.cx} cy={props.cy} r={2} fill="#374151" />
                    }
                    return (
                      <polygon
                        key={props.payload.date}
                        points={`${props.cx},${props.cy - 6} ${props.cx - 5},${props.cy + 4} ${props.cx + 5},${props.cy + 4}`}
                        fill="#B91C1C"
                      />
                    )
                  }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>

          {mode === 'technical' && (
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700 space-y-1">
              <div><span className="font-semibold">Method:</span> {data.method.name} (window = {data.method.window_days} days, z &gt; {data.method.z_threshold})</div>
              <div><span className="font-semibold">Limitations:</span> {data.evidence.limitations}</div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
