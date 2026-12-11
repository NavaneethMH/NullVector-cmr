import { useEffect, useRef, useState } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { API_BASE, apiFetch } from '../api/client'
import { EvidenceBadge } from '../components/EvidenceBadge'
import { ErrorState, LoadingState } from '../components/States'
import { StatusChip } from '../components/StatusChip'
import { SyntheticBanner } from '../components/SyntheticBanner'
import { useMode } from '../context/ModeContext'
import { useRegion } from '../context/RegionContext'
import { SitePicker } from '../components/SitePicker'
import { Evidence, Well } from '../types'

interface WellsResponse {
  site: string
  limits_source: string
  wells: Well[]
  evidence: Evidence
}

interface IdwResponse {
  parameter: string
  unit: string
  power: number
  wells_used: number
  grid: GeoJSON.FeatureCollection
  validation: { method: string; mae: number }
  evidence: Evidence
}

const STATUS_COLOR: Record<string, string> = {
  WITHIN: '#1D6AA8',
  ABOVE_ACCEPTABLE: '#D08A1E',
  ABOVE_PERMISSIBLE: '#A61B1B',
  NOT_MEASURED: '#9AA39E',
}

// How parameter codes from the API should be shown
const PARAM_LABEL: Record<string, string> = {
  ph: 'pH', tds: 'TDS', nitrate: 'Nitrate', fluoride: 'Fluoride', arsenic: 'Arsenic', lead: 'Lead',
}

export function AquaTrace() {
  const { mode } = useMode()
  const { sites, siteFor } = useRegion()
  const activeSite = siteFor('aquatrace')
  const [data, setData] = useState<WellsResponse | null>(null)
  const [selectedWell, setSelectedWell] = useState<Well | null>(null)
  const [idwParam, setIdwParam] = useState<string>('nitrate')
  const [idwPower, setIdwPower] = useState<number>(2)
  const [idwData, setIdwData] = useState<IdwResponse | null>(null)
  const [showIdw, setShowIdw] = useState<boolean>(true)
  const [uploadError, setUploadError] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const mapRef = useRef<L.Map | null>(null)
  const mapElRef = useRef<HTMLDivElement | null>(null)
  const idwLayerRef = useRef<L.GeoJSON | null>(null)

  // Bumping this number re-runs the loading effect (used by "Try again")
  const [reloadKey, setReloadKey] = useState(0)
  const load = () => setReloadKey((k) => k + 1)

  // Load the wells for the selected site, again whenever the site changes
  useEffect(() => {
    let cancelled = false // ignore the answer if the user has already switched site
    setError(null)
    setData(null)
    setIdwData(null)
    setSelectedWell(null)
    apiFetch<WellsResponse>(`/api/aquatrace/wells?site=${encodeURIComponent(activeSite)}`)
      .then((res) => {
        if (cancelled) return
        setData(res)
        if (res.wells.length > 0) setSelectedWell(res.wells[0])
      })
      .catch((e) => { if (!cancelled) setError(e.message) })
    return () => { cancelled = true }
  }, [activeSite, reloadKey])

  // The estimate layer is computed from the site's stored wells, so skip it for uploaded CSVs
  const isUpload = data?.site === 'uploaded'

  useEffect(() => {
    if (!data || isUpload) {
      setIdwData(null)
      return
    }
    let cancelled = false
    apiFetch<IdwResponse>(`/api/aquatrace/idw?site=${encodeURIComponent(data.site)}&parameter=${idwParam}&power=${idwPower}`)
      .then((res) => { if (!cancelled) setIdwData(res) })
      .catch(() => { if (!cancelled) setIdwData(null) })
    return () => { cancelled = true }
  }, [data, isUpload, idwParam, idwPower])

  useEffect(() => {
    if (!data || !mapElRef.current || mapRef.current) return
    const map = L.map(mapElRef.current)
    // Centre on this site's wells; fall back to the site's listed location
    const site = sites.find((s) => s.id === data.site)
    if (data.wells.length > 0) {
      map.fitBounds(L.latLngBounds(data.wells.map((w) => [w.lat, w.lon] as [number, number])), { padding: [30, 30] })
    } else {
      map.setView(site ? [site.lat, site.lon] : [12.9716, 77.5946], 12)
    }
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
    }).addTo(map)

    data.wells.forEach((w) => {
      const marker = L.circleMarker([w.lat, w.lon], {
        radius: 8,
        color: '#ffffff',
        weight: 2,
        fillColor: STATUS_COLOR[w.worst_status] || '#9CA3AF',
        fillOpacity: 1,
      }).addTo(map)
      marker.bindTooltip(`Well ${w.well_id}`)
      marker.on('click', () => setSelectedWell(w))
    })

    mapRef.current = map
    return () => {
      map.remove()
      mapRef.current = null
    }
  }, [data])

  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    if (idwLayerRef.current) {
      idwLayerRef.current.remove()
      idwLayerRef.current = null
    }
    if (showIdw && idwData) {
      const vals = idwData.grid.features.map((f) => Number(f.properties?.value ?? 0))
      const minV = Math.min(...vals)
      const maxV = Math.max(...vals) || 1
      idwLayerRef.current = L.geoJSON(idwData.grid, {
        style: (feature) => {
          const v = Number(feature?.properties?.value ?? 0)
          const t = (v - minV) / (maxV - minV || 1)
          const color = t > 0.66 ? '#A61B1B' : t > 0.33 ? '#D08A1E' : '#1D6AA8'
          return { stroke: false, fillColor: color, fillOpacity: 0.18 }
        },
      }).addTo(map)
    }
    // data is listed so the layer is redrawn when the map is rebuilt for new wells
  }, [data, idwData, showIdw])

  const handleCsvUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    setUploadError(null)
    const form = new FormData()
    form.append('file', file)
    try {
      const res = await fetch(`${API_BASE}/api/aquatrace/upload`, { method: 'POST', body: form })
      if (!res.ok) {
        const err = await res.json().catch(() => ({ detail: `HTTP ${res.status}` }))
        throw new Error(err.detail || 'Upload failed')
      }
      const uploaded: WellsResponse = await res.json()
      setData(uploaded)
      if (uploaded.wells.length > 0) setSelectedWell(uploaded.wells[0])
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Upload failed')
    }
  }

  const downloadCsv = () => {
    if (!data) return
    const header = 'well_id,lat,lon,sample_date,ph,tds,nitrate,fluoride,arsenic,lead,worst_status\n'
    const rows = data.wells.map((w) =>
      [w.well_id, w.lat, w.lon, w.sample_date, w.values.ph ?? '', w.values.tds ?? '', w.values.nitrate ?? '', w.values.fluoride ?? '', w.values.arsenic ?? '', w.values.lead ?? '', w.worst_status].join(',')
    )
    const blob = new Blob([header + rows.join('\n')], { type: 'text/csv' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'aquatrace_wells.csv'
    a.click()
    URL.revokeObjectURL(url)
  }

  if (error) return <div className="max-w-7xl mx-auto p-4"><ErrorState message={error} onRetry={load} /></div>
  if (!data) return <div className="max-w-7xl mx-auto p-4"><LoadingState /></div>

  return (
    <div>
      <SyntheticBanner show={data.evidence.class === 'SYNTHETIC'} />
      <div className="max-w-7xl mx-auto px-4 py-6 sm:px-6 grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-7 space-y-3">
          <div ref={mapElRef} className="w-full h-[420px] rounded-md border border-line z-10" />
          <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-muted">
            <div className="flex flex-wrap items-center gap-3">
              {(['WITHIN', 'ABOVE_ACCEPTABLE', 'ABOVE_PERMISSIBLE'] as const).map((st) => (
                <span key={st} className="inline-flex items-center gap-1.5">
                  <span className="w-3 h-3 rounded-full inline-block ring-2 ring-white" style={{ background: STATUS_COLOR[st] }} aria-hidden="true" />
                  {st === 'WITHIN' ? 'Within limit' : st === 'ABOVE_ACCEPTABLE' ? 'Above acceptable' : 'Above permissible'}
                </span>
              ))}
            </div>
            {isUpload ? (
              <span>The estimated layer is not available for uploaded wells.</span>
            ) : (
              <label className="inline-flex items-center gap-2 font-medium text-ink cursor-pointer">
                <input type="checkbox" checked={showIdw} onChange={(e) => setShowIdw(e.target.checked)} />
                Shade estimated levels between wells (modelled)
              </label>
            )}
          </div>
        </div>

        <div className="lg:col-span-5 panel p-5 space-y-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h1 className="text-2xl font-bold">AquaTrace</h1>
              <p className="text-sm text-muted">
                {isUpload ? 'Your uploaded wells' : sites.find((s) => s.id === data.site)?.name ?? data.site}. Checked against {data.limits_source}
              </p>
            </div>
            <EvidenceBadge evidence={data.evidence} />
          </div>

          <SitePicker module="aquatrace" />

          <div className="note">
            Nearby groundwater measurements do <strong>not</strong> certify household drinking-water safety.
          </div>

          {selectedWell && (
            <div className="space-y-3 border-t border-line pt-4">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-bold">Well {selectedWell.well_id}</h2>
                <StatusChip status={selectedWell.worst_status} />
              </div>
              <p className="text-sm text-ink">{selectedWell.summary_public}</p>

              {mode === 'technical' && (
                <div className="space-y-3">
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm border-collapse">
                      <thead>
                        <tr className="border-b border-ink text-left text-muted">
                          <th className="py-1.5">Parameter</th>
                          <th className="py-1.5">Value</th>
                          <th className="py-1.5">Limit</th>
                          <th className="py-1.5">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-line tabular-nums">
                        {selectedWell.flags.map((f) => (
                          <tr key={f.parameter}>
                            <td className="py-1.5 font-medium">{PARAM_LABEL[f.parameter] ?? f.parameter}</td>
                            <td className="py-1.5">
                              {f.value === null ? 'Not measured' : `${f.value} ${selectedWell.units[f.parameter] || ''}`}
                            </td>
                            <td className="py-1.5">{f.permissible ?? '—'}</td>
                            <td className="py-1.5"><StatusChip status={f.status} /></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <div className="note space-y-2">
                    <div className="font-semibold text-ink">Estimated layer (inverse distance weighting, modelled)</div>
                    <div className="flex flex-wrap gap-3 items-center">
                      <label className="flex items-center gap-1.5">
                        Parameter
                        <select value={idwParam} onChange={(e) => setIdwParam(e.target.value)} className="field w-auto py-1">
                          <option value="nitrate">Nitrate</option>
                          <option value="tds">TDS</option>
                          <option value="fluoride">Fluoride</option>
                          <option value="ph">pH</option>
                        </select>
                      </label>
                      <label className="flex items-center gap-1.5">
                        Power {idwPower}
                        <input type="range" min={1} max={3} step={0.5} value={idwPower} onChange={(e) => setIdwPower(Number(e.target.value))} />
                      </label>
                    </div>
                    {idwData && (
                      <div className="text-muted">
                        Leave-one-out mean absolute error: <strong>{idwData.validation.mae} {idwData.unit}</strong> ({idwData.wells_used} wells)
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={downloadCsv}
                      className="btn-primary"
                    >
                      Download wells as CSV
                    </button>
                    <label className="btn-secondary cursor-pointer">
                      Upload wells CSV
                      <input type="file" accept=".csv" onChange={handleCsvUpload} className="hidden" />
                    </label>
                  </div>
                  {uploadError && <p className="text-sm text-[#A61B1B]" role="alert">{uploadError}</p>}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
