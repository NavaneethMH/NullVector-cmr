import { useEffect, useMemo, useRef, useState } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { X } from 'lucide-react'
import { API_BASE, apiFetch } from '../api/client'
import { EvidenceBadge } from '../components/EvidenceBadge'
import { ErrorState } from '../components/States'
import { StatusChip } from '../components/StatusChip'
import { SitePicker } from '../components/SitePicker'
import { BasemapToggle, DemoDataLine, MapWorkspace } from '../components/workspace/MapWorkspace'
import { useMode } from '../context/ModeContext'
import { useRegion } from '../context/RegionContext'
import { addBasemap, BasemapKind, savedBasemap } from '../lib/basemap'
import { THEME } from '../lib/theme'
import { Evidence, WaterStatus, Well } from '../types'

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

const STATUS_COLOR: Record<WaterStatus, string> = {
  WITHIN: THEME.water,
  ABOVE_ACCEPTABLE: THEME.warn,
  ABOVE_PERMISSIBLE: THEME.danger,
  NOT_MEASURED: '#6F675E',
}
const STATUS_LABEL: Record<WaterStatus, string> = {
  WITHIN: 'Within limit',
  ABOVE_ACCEPTABLE: 'Above acceptable',
  ABOVE_PERMISSIBLE: 'Above permissible',
  NOT_MEASURED: 'Not measured',
}
// Worst first, so the list starts with the wells that need attention
const STATUS_ORDER: WaterStatus[] = ['ABOVE_PERMISSIBLE', 'ABOVE_ACCEPTABLE', 'WITHIN', 'NOT_MEASURED']

const PARAM_LABEL: Record<string, string> = {
  ph: 'pH', tds: 'TDS', nitrate: 'Nitrate', fluoride: 'Fluoride', arsenic: 'Arsenic', lead: 'Lead',
}
type ColourBy = 'worst' | 'nitrate' | 'tds' | 'fluoride' | 'arsenic' | 'lead' | 'ph'

function statusFor(w: Well, by: ColourBy): WaterStatus {
  if (by === 'worst') return w.worst_status
  return w.flags.find((f) => f.parameter === by)?.status ?? 'NOT_MEASURED'
}

export function AquaTrace() {
  const { mode } = useMode()
  const { sites, siteFor } = useRegion()
  const activeSite = siteFor('aquatrace')
  const [data, setData] = useState<WellsResponse | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [hoverId, setHoverId] = useState<string | null>(null)
  const [colourBy, setColourBy] = useState<ColourBy>('worst')
  const [hidden, setHidden] = useState<Set<WaterStatus>>(new Set())
  const [basemap, setBasemap] = useState<BasemapKind>(savedBasemap)
  const [showIdw, setShowIdw] = useState(true)
  const [idwParam, setIdwParam] = useState('nitrate')
  const [idwPower, setIdwPower] = useState(2)
  const [idwData, setIdwData] = useState<IdwResponse | null>(null)
  const [uploadError, setUploadError] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)

  const mapElRef = useRef<HTMLDivElement | null>(null)
  const mapRef = useRef<L.Map | null>(null)
  const basemapRef = useRef<ReturnType<typeof addBasemap> | null>(null)
  const markersRef = useRef<Map<string, L.CircleMarker>>(new Map())
  const idwLayerRef = useRef<L.GeoJSON | null>(null)

  // The map is made once; data layers are swapped when the site changes
  useEffect(() => {
    if (!mapElRef.current) return
    const map = L.map(mapElRef.current, { zoomControl: false }).setView([12.97, 77.59], 11)
    L.control.zoom({ position: 'bottomright' }).addTo(map)
    basemapRef.current = addBasemap(map, savedBasemap())
    mapRef.current = map
    return () => {
      map.remove()
      mapRef.current = null
    }
  }, [])

  useEffect(() => basemapRef.current?.set(basemap), [basemap])

  // Load the wells for the selected site, again whenever the site changes
  useEffect(() => {
    let cancelled = false
    setError(null)
    setData(null)
    setSelectedId(null)
    apiFetch<WellsResponse>(`/api/aquatrace/wells?site=${encodeURIComponent(activeSite)}`)
      .then((res) => { if (!cancelled) setData(res) })
      .catch((e) => { if (!cancelled) setError(e.message) })
    return () => { cancelled = true }
  }, [activeSite, reloadKey])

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

  // Draw one marker per well when the wells change
  useEffect(() => {
    const map = mapRef.current
    if (!map || !data) return
    markersRef.current.forEach((m) => m.remove())
    markersRef.current.clear()
    data.wells.forEach((w) => {
      const m = L.circleMarker([w.lat, w.lon], { radius: 8, color: THEME.paper, weight: 2, fillOpacity: 1 })
        .addTo(map)
        .bindTooltip(`Well ${w.well_id}`, { direction: 'top', offset: [0, -8] })
      m.on('click', () => setSelectedId(w.well_id))
      m.on('mouseover', () => setHoverId(w.well_id))
      m.on('mouseout', () => setHoverId(null))
      markersRef.current.set(w.well_id, m)
    })
  }, [data])

  // Fit the map to the wells. Kept apart from the markers: the site list can arrive after the
  // data, and rebuilding the markers then would drop their colours.
  useEffect(() => {
    const map = mapRef.current
    if (!map || !data) return
    if (data.wells.length > 0) {
      // Leave room for the panel on the left
      map.fitBounds(L.latLngBounds(data.wells.map((w) => [w.lat, w.lon] as [number, number])), {
        paddingTopLeft: [window.innerWidth >= 1024 ? 400 : 20, 30],
        paddingBottomRight: [window.innerWidth >= 1024 ? 380 : 20, 30],
      })
    } else {
      const site = sites.find((s) => s.id === data.site)
      if (site) map.setView([site.lat, site.lon], 12)
    }
  }, [data, sites])

  // Restyle markers when colouring, filters, hover or selection change
  useEffect(() => {
    if (!data) return
    data.wells.forEach((w) => {
      const m = markersRef.current.get(w.well_id)
      if (!m) return
      const st = statusFor(w, colourBy)
      const isSel = w.well_id === selectedId
      const isHover = w.well_id === hoverId
      const off = hidden.has(st)
      m.setStyle({
        fillColor: STATUS_COLOR[st],
        color: isSel ? THEME.ink : THEME.paper,
        weight: isSel ? 3 : 2,
        opacity: off ? 0.15 : 1,
        fillOpacity: off ? 0.12 : 1,
      })
      m.setRadius(isSel || isHover ? 11 : 8)
      if (isSel || isHover) m.bringToFront()
    })
  }, [data, colourBy, hidden, selectedId, hoverId])

  // Estimated layer between wells
  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    idwLayerRef.current?.remove()
    idwLayerRef.current = null
    if (showIdw && idwData) {
      const vals = idwData.grid.features.map((f) => Number(f.properties?.value ?? 0))
      const minV = Math.min(...vals)
      const maxV = Math.max(...vals) || 1
      idwLayerRef.current = L.geoJSON(idwData.grid, {
        interactive: false,
        style: (feature) => {
          const t = (Number(feature?.properties?.value ?? 0) - minV) / (maxV - minV || 1)
          const color = t > 0.66 ? THEME.danger : t > 0.33 ? THEME.warn : THEME.water
          return { stroke: false, fillColor: color, fillOpacity: 0.22 }
        },
      }).addTo(map)
      idwLayerRef.current.bringToBack()
    }
  }, [idwData, showIdw])

  const selected = data?.wells.find((w) => w.well_id === selectedId) ?? null

  const counts = useMemo(() => {
    const c: Record<WaterStatus, number> = { WITHIN: 0, ABOVE_ACCEPTABLE: 0, ABOVE_PERMISSIBLE: 0, NOT_MEASURED: 0 }
    data?.wells.forEach((w) => (c[statusFor(w, colourBy)] += 1))
    return c
  }, [data, colourBy])

  const sortedWells = useMemo(
    () => [...(data?.wells ?? [])].sort((a, b) => STATUS_ORDER.indexOf(statusFor(a, colourBy)) - STATUS_ORDER.indexOf(statusFor(b, colourBy))),
    [data, colourBy],
  )

  const focusWell = (w: Well) => {
    setSelectedId(w.well_id)
    mapRef.current?.panTo([w.lat, w.lon])
  }

  const toggleStatus = (st: WaterStatus) =>
    setHidden((prev) => {
      const next = new Set(prev)
      if (next.has(st)) next.delete(st)
      else next.add(st)
      return next
    })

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
      setData(await res.json())
      setSelectedId(null)
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Upload failed')
    }
  }

  const downloadCsv = () => {
    if (!data) return
    const header = 'well_id,lat,lon,sample_date,ph,tds,nitrate,fluoride,arsenic,lead,worst_status\n'
    const rows = data.wells.map((w) =>
      [w.well_id, w.lat, w.lon, w.sample_date, w.values.ph ?? '', w.values.tds ?? '', w.values.nitrate ?? '', w.values.fluoride ?? '', w.values.arsenic ?? '', w.values.lead ?? '', w.worst_status].join(','),
    )
    const blob = new Blob([header + rows.join('\n')], { type: 'text/csv' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'aquatrace_wells.csv'
    a.click()
    URL.revokeObjectURL(url)
  }

  const flagged = counts.ABOVE_ACCEPTABLE + counts.ABOVE_PERMISSIBLE
  const measured = (data?.wells.length ?? 0) - counts.NOT_MEASURED

  const panel = (
    <>
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">AquaTrace</h1>
          <p className="text-sm text-muted">
            {isUpload ? 'Your uploaded wells' : sites.find((s) => s.id === data?.site)?.name ?? activeSite}
          </p>
        </div>
        {data && <EvidenceBadge evidence={data.evidence} />}
      </div>
      {data?.evidence.class === 'SYNTHETIC' && <DemoDataLine />}
      <SitePicker module="aquatrace" />

      {error && <ErrorState message={error} onRetry={() => setReloadKey((k) => k + 1)} />}
      {!data && !error && <p className="text-sm text-muted">Loading wells…</p>}

      {data && (
        <>
          <div>
            <div className="flex items-baseline gap-2">
              <span className="readout text-5xl">{flagged}</span>
              <span className="text-muted">of {measured} wells above a limit</span>
            </div>
            <p className="mt-1 text-xs text-muted">Checked against {data.limits_source}.</p>
            {/* Proportion bar: one segment per status */}
            <div className="mt-3 flex h-2 overflow-hidden rounded-sm bg-raised" aria-hidden="true">
              {STATUS_ORDER.map((st) => (
                <div key={st} style={{ width: `${(counts[st] / (data.wells.length || 1)) * 100}%`, background: STATUS_COLOR[st] }} />
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <label htmlFor="colour-by" className="label">Colour wells by</label>
            <select id="colour-by" value={colourBy} onChange={(e) => setColourBy(e.target.value as ColourBy)} className="field">
              <option value="worst">Worst result at each well</option>
              {(['nitrate', 'tds', 'fluoride', 'arsenic', 'lead', 'ph'] as const).map((p) => (
                <option key={p} value={p}>{PARAM_LABEL[p]}</option>
              ))}
            </select>
            <fieldset>
              <legend className="sr-only">Show or hide wells by status</legend>
              <div className="flex flex-wrap gap-1.5">
                {STATUS_ORDER.filter((st) => counts[st] > 0).map((st) => (
                  <button
                    key={st}
                    type="button"
                    aria-pressed={!hidden.has(st)}
                    onClick={() => toggleStatus(st)}
                    className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium ${
                      hidden.has(st) ? 'border-line text-muted line-through' : 'border-ink/25 text-ink'
                    }`}
                  >
                    <span className="h-2.5 w-2.5 rounded-full" style={{ background: STATUS_COLOR[st] }} aria-hidden="true" />
                    {STATUS_LABEL[st]} <span className="tabular-nums text-muted">{counts[st]}</span>
                  </button>
                ))}
              </div>
            </fieldset>
          </div>

          <div>
            <h2 className="mb-1 text-sm font-semibold">Wells</h2>
            <ul className="max-h-56 divide-y divide-line overflow-y-auto rounded border border-line" onMouseLeave={() => setHoverId(null)}>
              {sortedWells.map((w) => {
                const st = statusFor(w, colourBy)
                return (
                  <li key={w.well_id}>
                    <button
                      type="button"
                      onClick={() => focusWell(w)}
                      onMouseEnter={() => setHoverId(w.well_id)}
                      onFocus={() => setHoverId(w.well_id)}
                      aria-current={w.well_id === selectedId}
                      className={`flex w-full items-center justify-between gap-2 px-3 py-1.5 text-left text-sm hover:bg-raised ${
                        w.well_id === selectedId ? 'bg-raised' : ''
                      } ${hidden.has(st) ? 'opacity-40' : ''}`}
                    >
                      <span className="inline-flex items-center gap-2">
                        <span className="h-2.5 w-2.5 rounded-full" style={{ background: STATUS_COLOR[st] }} aria-hidden="true" />
                        Well {w.well_id}
                      </span>
                      <StatusChip status={st} />
                    </button>
                  </li>
                )
              })}
            </ul>
          </div>

          <section className="space-y-1 border-t border-line pt-4 text-sm" aria-label="Live data">
            <h2 className="font-bold">Live data</h2>
            <p className="text-muted">
              None yet. Groundwater cannot be seen from a satellite, and no free source publishes repeated, current
              well measurements for Bengaluru. Upload real lab or CGWB results{mode === 'technical' ? ' (CSV, below)' : ' in Technical mode'} to
              analyse them here.
            </p>
          </section>

          <div className="space-y-2 border-t border-line pt-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-semibold">Background</span>
              <BasemapToggle value={basemap} onChange={setBasemap} />
            </div>
            {isUpload ? (
              <p className="text-xs text-muted">The estimated layer is not available for uploaded wells.</p>
            ) : (
              <label className="flex cursor-pointer items-center gap-2 text-sm">
                <input type="checkbox" checked={showIdw} onChange={(e) => setShowIdw(e.target.checked)} />
                Shade estimated {PARAM_LABEL[idwParam]} between wells (modelled)
              </label>
            )}
            {mode === 'technical' && !isUpload && (
              <div className="flex flex-wrap items-center gap-3 text-sm">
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
                {idwData && (
                  <p className="w-full text-xs text-muted">
                    Leave-one-out mean absolute error {idwData.validation.mae} {idwData.unit} ({idwData.wells_used} wells).
                  </p>
                )}
              </div>
            )}
          </div>

          <p className="note">A nearby well result does not certify the water in a particular household.</p>

          {mode === 'technical' && (
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={downloadCsv} className="btn-secondary">Download wells as CSV</button>
              <label className="btn-secondary cursor-pointer">
                Upload wells CSV
                <input type="file" accept=".csv" onChange={handleCsvUpload} className="hidden" />
              </label>
              <p className="w-full text-xs text-muted">
                The file needs the columns well_id, lat, lon, sample_date, and any of ph, tds, nitrate, fluoride,
                arsenic, lead (in mg/L; pH has no unit). Leave a value blank if it was not measured.
              </p>
              {uploadError && <p className="w-full text-sm text-danger" role="alert">{uploadError}</p>}
            </div>
          )}
        </>
      )}
    </>
  )

  const inspector = selected && (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="text-xl font-bold">Well {selected.well_id}</h2>
          <p className="text-xs text-muted">Sampled {selected.sample_date}</p>
        </div>
        <button type="button" onClick={() => setSelectedId(null)} className="rounded p-1 text-muted hover:bg-raised hover:text-ink" aria-label="Close well details">
          <X className="h-4 w-4" />
        </button>
      </div>
      <StatusChip status={selected.worst_status} />
      <p className="text-sm">{selected.summary_public}</p>

      {/* Each measured value as a share of its permissible limit; the tick marks the limit */}
      <ul className="space-y-3">
        {selected.flags.map((f) => {
          const limit = typeof f.permissible === 'number' ? f.permissible : null
          const share = f.value !== null && limit ? Math.min(1.6, f.value / limit) : null
          return (
            <li key={f.parameter} className="text-sm">
              <div className="flex justify-between gap-2">
                <span className="font-medium">{PARAM_LABEL[f.parameter] ?? f.parameter}</span>
                <span className="tabular-nums text-muted">
                  {f.value === null ? 'Not measured' : `${f.value} ${selected.units[f.parameter] || ''}`}
                  {mode === 'technical' && f.permissible !== undefined && ` (limit ${f.permissible})`}
                </span>
              </div>
              {share !== null && (
                <div className="relative mt-1 h-1.5 rounded-sm bg-raised">
                  <div className="h-full rounded-sm" style={{ width: `${(share / 1.6) * 100}%`, background: STATUS_COLOR[f.status] }} />
                  <div className="absolute -top-1 h-3.5 w-px bg-ink" style={{ left: `${(1 / 1.6) * 100}%` }} aria-hidden="true" />
                </div>
              )}
            </li>
          )
        })}
      </ul>
      <p className="text-xs text-muted">The tick on each bar is the permissible limit.</p>
    </div>
  )

  return <MapWorkspace mapRef={mapElRef} panel={panel} inspector={inspector || undefined} />
}
