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
  WITHIN: '#2563EB',
  ABOVE_ACCEPTABLE: '#F59E0B',
  ABOVE_PERMISSIBLE: '#B91C1C',
  NOT_MEASURED: '#9CA3AF',
}

export function AquaTrace() {
  const { mode } = useMode()
  const { sites, selectedSiteId, setSelectedSiteId } = useRegion()
  const activeSite = sites.find((s) => s.id === selectedSiteId && s.module === 'aquatrace')?.id || 'aqua-1'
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

  const load = () => {
    setError(null)
    apiFetch<WellsResponse>('/api/aquatrace/wells?site=aqua-1')
      .then((res) => {
        setData(res)
        if (res.wells.length > 0) setSelectedWell(res.wells[0])
      })
      .catch((e) => setError(e.message))
  }

  useEffect(() => { load() }, [])

  useEffect(() => {
    if (!data) return
    apiFetch<IdwResponse>(`/api/aquatrace/idw?site=aqua-1&parameter=${idwParam}&power=${idwPower}`)
      .then(setIdwData)
      .catch(() => setIdwData(null))
  }, [data, idwParam, idwPower])

  useEffect(() => {
    if (!data || !mapElRef.current || mapRef.current) return
    const map = L.map(mapElRef.current).setView([12.9716, 77.5946], 12)
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
    }).addTo(map)

    data.wells.forEach((w) => {
      const marker = L.circleMarker([w.lat, w.lon], {
        radius: 8,
        color: '#ffffff',
        weight: 1.5,
        fillColor: STATUS_COLOR[w.worst_status] || '#9CA3AF',
        fillOpacity: 0.9,
      }).addTo(map)
      marker.bindTooltip(`${w.well_id}: ${w.worst_status}`)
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
          const color = t > 0.66 ? '#B91C1C' : t > 0.33 ? '#F59E0B' : '#2563EB'
          return { stroke: false, fillColor: color, fillOpacity: 0.28 }
        },
      }).addTo(map)
    }
  }, [idwData, showIdw])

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
      <div className="max-w-7xl mx-auto p-4 grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-7 space-y-3">
          <div ref={mapElRef} className="w-full h-[420px] rounded-xl border border-slate-200 z-10" />
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 bg-white p-3 rounded-lg border border-slate-200">
            <div className="flex flex-wrap items-center gap-3">
              <span className="inline-flex items-center gap-1"><span className="w-3 h-3 rounded-full inline-block" style={{ background: '#2563EB' }} /> Within</span>
              <span className="inline-flex items-center gap-1"><span className="w-3 h-3 rounded-full inline-block" style={{ background: '#F59E0B' }} /> Above acceptable</span>
              <span className="inline-flex items-center gap-1"><span className="w-3 h-3 rounded-full inline-block" style={{ background: '#B91C1C' }} /> Above permissible</span>
            </div>
            <label className="inline-flex items-center gap-1.5 font-medium text-slate-800 cursor-pointer">
              <input type="checkbox" checked={showIdw} onChange={(e) => setShowIdw(e.target.checked)} />
              Show IDW estimate layer (MODELLED)
            </label>
          </div>
        </div>

        <div className="lg:col-span-5 bg-white rounded-xl border border-slate-200 p-4 space-y-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h1 className="text-xl font-bold text-slate-900">AquaTrace</h1>
              <p className="text-xs text-slate-500">Checked against {data.limits_source}</p>
            </div>
            <EvidenceBadge evidence={data.evidence} />
          </div>

          <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700">
            Nearby groundwater measurements do <strong>not</strong> certify household drinking-water safety.
          </div>

          {selectedWell && (
            <div className="space-y-3 border-t border-slate-100 pt-3">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-slate-900">Well {selectedWell.well_id}</span>
                <StatusChip status={selectedWell.worst_status} />
              </div>
              <p className="text-sm text-slate-700">{selectedWell.summary_public}</p>

              {mode === 'technical' && (
                <div className="space-y-3">
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200 text-left text-slate-500">
                          <th className="py-1.5">Parameter</th>
                          <th className="py-1.5">Value</th>
                          <th className="py-1.5">Limit</th>
                          <th className="py-1.5">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 tabular-nums">
                        {selectedWell.flags.map((f) => (
                          <tr key={f.parameter}>
                            <td className="py-1.5 font-medium uppercase">{f.parameter}</td>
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

                  <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-2 text-xs">
                    <div className="font-semibold text-slate-800">IDW Interpolation Controls (MODELLED)</div>
                    <div className="flex flex-wrap gap-3 items-center">
                      <label className="flex items-center gap-1.5">
                        Param:
                        <select value={idwParam} onChange={(e) => setIdwParam(e.target.value)} className="border border-slate-300 rounded px-2 py-1 bg-white">
                          <option value="nitrate">Nitrate</option>
                          <option value="tds">TDS</option>
                          <option value="fluoride">Fluoride</option>
                          <option value="ph">pH</option>
                        </select>
                      </label>
                      <label className="flex items-center gap-1.5">
                        Power ({idwPower}):
                        <input type="range" min={1} max={3} step={0.5} value={idwPower} onChange={(e) => setIdwPower(Number(e.target.value))} />
                      </label>
                    </div>
                    {idwData && (
                      <div className="text-slate-600">
                        LOO MAE: <strong>{idwData.validation.mae} {idwData.unit}</strong> ({idwData.wells_used} wells)
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={downloadCsv}
                      className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-teal-700 text-white hover:bg-teal-800"
                    >
                      Download Wells CSV
                    </button>
                    <label className="px-3 py-1.5 rounded-lg text-xs font-semibold border border-teal-700 text-teal-800 hover:bg-teal-50 cursor-pointer">
                      Upload Wells CSV
                      <input type="file" accept=".csv" onChange={handleCsvUpload} className="hidden" />
                    </label>
                  </div>
                  {uploadError && <p className="text-xs text-red-700">{uploadError}</p>}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
