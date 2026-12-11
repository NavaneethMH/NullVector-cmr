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
import { SitePicker } from '../components/SitePicker'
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
  const { siteFor } = useRegion()
  const activeSite = siteFor('methanemap')
  const [data, setData] = useState<MethaneResponse | null>(null)
  const [error, setError] = useState<string | null>(null)
  const mapRef = useRef<L.Map | null>(null)
  const mapElRef = useRef<HTMLDivElement | null>(null)

  // Bumping this number re-runs the loading effect (used by "Try again")
  const [reloadKey, setReloadKey] = useState(0)
  const load = () => setReloadKey((k) => k + 1)

  // Load the selected site, again whenever the site changes
  useEffect(() => {
    let cancelled = false // ignore the answer if the user has already switched site
    setError(null)
    setData(null)
    apiFetch<MethaneResponse>(`/api/methanemap/series?site=${encodeURIComponent(activeSite)}`)
      .then((res) => { if (!cancelled) setData(res) })
      .catch((e) => { if (!cancelled) setError(e.message) })
    return () => { cancelled = true }
  }, [activeSite, reloadKey])

  useEffect(() => {
    if (!data || !mapElRef.current || mapRef.current) return
    const map = L.map(mapElRef.current)
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
    }).addTo(map)

    const siteLayer = L.geoJSON(data.site_geojson, {
      style: { color: '#A85B12', weight: 2, fillOpacity: 0.12 },
      pointToLayer: (_, latlng) => L.circleMarker(latlng, { radius: 7, color: '#ffffff', weight: 2, fillColor: '#1B2622', fillOpacity: 1 }),
    }).addTo(map)
    // Centre on this site's landfill and satellite pixel
    map.fitBounds(siteLayer.getBounds(), { padding: [30, 30] })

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
      <div className="max-w-7xl mx-auto px-4 py-6 sm:px-6 grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-5 space-y-3">
          <div ref={mapElRef} className="w-full h-[380px] rounded-md border border-line z-10" />
          <p className="text-sm text-muted">
            The dark dot is the landfill. The shaded box is one satellite pixel, about 5.5 × 7 km, which is the smallest area the satellite can tell apart.
          </p>
        </div>

        <div className="lg:col-span-7 panel p-5 space-y-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h1 className="text-2xl font-bold">MethaneMap</h1>
              <p className="text-sm text-muted">{data.name}</p>
            </div>
            <EvidenceBadge evidence={data.evidence} />
          </div>

          <SitePicker module="methanemap" />

          {!data.sufficient_data && (
            <div className="px-3 py-2 rounded-sm border-l-4 border-methane bg-[#FBF1DC] text-sm text-[#6B3D0A]">
              Too few satellite observations ({data.valid_days} valid days) for a reliable trend.
            </div>
          )}

          <p className="text-sm text-muted">
            {mode === 'public'
              ? `Unusual methane levels were seen on ${data.anomaly_count} days out of ${data.valid_days} measured. This is a signal to investigate, not proof of a leak.`
              : `Detected ${data.anomaly_count} potential anomaly days out of ${data.valid_days} valid observation days (${data.total_days}-day period).`}
          </p>

          <div>
          <p className="text-xs text-muted">Methane concentration (XCH4, ppb) per valid day. <span className="text-methane" aria-hidden="true">▲</span> Flagged day, well above the recent {data.method.window_days}-day pattern</p>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={data.series}>
                <CartesianGrid stroke="#E7EAE7" vertical={false} />
                <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#58635E' }} tickLine={false} axisLine={{ stroke: '#D9DED9' }} minTickGap={24} />
                <YAxis domain={['auto', 'auto']} tick={{ fontSize: 11, fill: '#58635E' }} tickLine={false} axisLine={false} width={48} />
                <Tooltip contentStyle={{ border: '1px solid #D9DED9', borderRadius: 4, fontSize: 12 }} />
                <Line
                  type="linear"
                  dataKey="xch4_ppb"
                  stroke="#1B2622"
                  strokeWidth={1.5}
                  dot={(props: { cx?: number; cy?: number; payload?: MethanePoint }) => {
                    if (!props.payload?.anomaly || props.cx === undefined || props.cy === undefined) {
                      return <circle key={props.payload?.date} cx={props.cx} cy={props.cy} r={2} fill="#1B2622" />
                    }
                    return (
                      <polygon
                        key={props.payload.date}
                        points={`${props.cx},${props.cy - 6} ${props.cx - 5},${props.cy + 4} ${props.cx + 5},${props.cy + 4}`}
                        fill="#A85B12"
                      />
                    )
                  }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
          </div>

          {mode === 'technical' && (
            <div className="note space-y-1">
              <div><span className="font-semibold text-ink">Method:</span> {data.method.name} (window = {data.method.window_days} days, z &gt; {data.method.z_threshold})</div>
              <div><span className="font-semibold text-ink">Limitations:</span> {data.evidence.limitations}</div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
