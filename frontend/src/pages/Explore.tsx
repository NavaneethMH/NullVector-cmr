import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import * as maplibregl from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
// MapLibre finds its worker next to its own file, which a bundler moves. Point it at the
// copy Vite ships instead; without this the map never draws (the old 3D page crashed here).
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'
import { apiFetch } from '../api/client'
import { DemoDataLine } from '../components/workspace/MapWorkspace'
import { useRegion } from '../context/RegionContext'
import { EOX_ATTRIBUTION, ESRI_ATTRIBUTION, LABELS_URL } from '../lib/basemap'
import { MODULES, ModuleKey } from '../lib/modules'
import { prefersReducedMotion } from '../lib/motion'
import { THEME } from '../lib/theme'
import { SiteInfo } from '../types'

maplibregl.setWorkerUrl(maplibreWorkerUrl)

const MODULE_ORDER: ModuleKey[] = ['aquatrace', 'methanemap', 'mineregen']
const LAYER_PREFIX: Record<ModuleKey, string> = { aquatrace: 'aqua-wells-', methanemap: 'methane-pixel-', mineregen: 'mine-boundary-' }
// How close to fly for each kind of site: a well cluster, a 5.5 × 7 km pixel, a mine
const FLY_ZOOM: Record<ModuleKey, number> = { aquatrace: 11.2, methanemap: 10.6, mineregen: 12.6 }
// Real India (all-India view) as the homepage map.
const HOME = { center: [79.0, 22.5] as [number, number], zoom: 4.4, pitch: 0, bearing: 0 }

interface Headline {
  figure: string
  text: string
}

// One headline number per site, in that module's own units
async function loadHeadline(site: SiteInfo): Promise<Headline> {
  const q = `?site=${encodeURIComponent(site.id)}`
  if (site.module === 'aquatrace') {
    const r = await apiFetch<{ wells: { worst_status: string }[] }>(`/api/aquatrace/wells${q}`)
    const bad = r.wells.filter((w) => w.worst_status === 'ABOVE_ACCEPTABLE' || w.worst_status === 'ABOVE_PERMISSIBLE').length
    return { figure: `${bad} of ${r.wells.length}`, text: 'wells above a drinking-water limit' }
  }
  if (site.module === 'methanemap') {
    const r = await apiFetch<{ anomaly_count: number; valid_days: number }>(`/api/methanemap/series${q}`)
    return { figure: `${r.anomaly_count} of ${r.valid_days}`, text: 'measured days with unusually high methane' }
  }
  const r = await apiFetch<{ stats: { loss_ha: number; gain_ha: number } }>(`/api/mineregen/change${q}`)
  return { figure: `${r.stats.loss_ha} ha`, text: `lost green cover; ${r.stats.gain_ha} ha gained` }
}

export function Explore() {
  const { sites, setSelectedSiteId } = useRegion()
  const navigate = useNavigate()
  const containerRef = useRef<HTMLDivElement | null>(null)
  const mapRef = useRef<maplibregl.Map | null>(null)
  const markersRef = useRef<maplibregl.Marker[]>([])
  const [ready, setReady] = useState(false)
  const [webglFailed, setWebglFailed] = useState(false)
  const [active, setActive] = useState<SiteInfo | null>(null)
  const [headlines, setHeadlines] = useState<Record<string, Headline | 'error'>>({})
  const [visible, setVisible] = useState<Record<ModuleKey, boolean>>({ aquatrace: true, methanemap: true, mineregen: true })
  const [realtime, setRealtime] = useState<any>(null)
  const [realtimeLoading, setRealtimeLoading] = useState(false)

  // The globe, with real terrain and Sentinel-2 imagery
  useEffect(() => {
    if (!containerRef.current) return
    let map: maplibregl.Map
    try {
      map = new maplibregl.Map({
        container: containerRef.current,
        style: {
          version: 8,
          projection: { type: 'globe' },
          sky: {
            'sky-color': '#1B1916',
            'horizon-color': '#3B4A55',
            'fog-color': '#2A2622',
            'atmosphere-blend': ['interpolate', ['linear'], ['zoom'], 0, 1, 7, 0.6, 10, 0],
          },
          sources: {
            imagery: {
              type: 'raster',
              tiles: ['https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless-2020_3857/default/g/{z}/{y}/{x}.jpg'],
              tileSize: 256,
              maxzoom: 17,
              attribution: EOX_ATTRIBUTION,
            },
            labels: {
              type: 'raster',
              tiles: [LABELS_URL],
              tileSize: 256,
              attribution: ESRI_ATTRIBUTION,
            },
            dem: {
              type: 'raster-dem',
              tiles: ['https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'],
              tileSize: 256,
              encoding: 'terrarium',
              maxzoom: 14,
              attribution: 'Terrain: <a href="https://registry.opendata.aws/terrain-tiles/">AWS Terrain Tiles</a>',
            },
          },
          terrain: { source: 'dem', exaggeration: 1.5 },
          layers: [
            { id: 'imagery', type: 'raster', source: 'imagery' },
            { id: 'labels', type: 'raster', source: 'labels', paint: { 'raster-opacity': 0.85 } },
          ],
        },
        // Start far out, so the first view is the whole planet
        center: [72, 18],
        zoom: 1.4,
        maxPitch: 75,
        attributionControl: { compact: true },
      })
    } catch {
      setWebglFailed(true)
      return
    }

    map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'bottom-right')
    mapRef.current = map

    map.on('load', () => {
      setReady(true)
      // Land on real India (homepage view).
      if (prefersReducedMotion()) map.jumpTo(HOME)
      else map.flyTo({ ...HOME, duration: 2600, curve: 1.2 })
    })

    return () => {
      markersRef.current.forEach((m) => m.remove())
      markersRef.current = []
      map.remove()
      mapRef.current = null
      setReady(false)
    }
  }, [])

  // Detail layers for every site (wells, methane pixel, mine boundary)
  useEffect(() => {
    const map = mapRef.current
    if (!map || !ready) return
    let cancelled = false
    const addSite = async (site: SiteInfo) => {
      const sourceId = `site-${site.id}`
      if (map.getSource(sourceId)) return
      const q = `?site=${encodeURIComponent(site.id)}`
      const layerId = `${LAYER_PREFIX[site.module]}${site.id}`
      try {
        if (site.module === 'mineregen') {
          const r = await apiFetch<{ boundary: GeoJSON.FeatureCollection }>(`/api/mineregen/change${q}`)
          if (cancelled || map.getSource(sourceId)) return
          map.addSource(sourceId, { type: 'geojson', data: r.boundary })
          map.addLayer({ id: layerId, type: 'line', source: sourceId, paint: { 'line-color': THEME.land, 'line-width': 2.5 } })
        } else if (site.module === 'methanemap') {
          const r = await apiFetch<{ site_geojson: GeoJSON.FeatureCollection }>(`/api/methanemap/series${q}`)
          if (cancelled || map.getSource(sourceId)) return
          map.addSource(sourceId, { type: 'geojson', data: r.site_geojson })
          map.addLayer({
            id: layerId,
            type: 'fill',
            source: sourceId,
            filter: ['==', ['geometry-type'], 'Polygon'],
            paint: { 'fill-color': THEME.methane, 'fill-opacity': 0.25, 'fill-outline-color': THEME.methane },
          })
        } else {
          const r = await apiFetch<{ wells: { well_id: string; lat: number; lon: number; worst_status: string }[] }>(`/api/aquatrace/wells${q}`)
          if (cancelled || map.getSource(sourceId)) return
          map.addSource(sourceId, {
            type: 'geojson',
            data: {
              type: 'FeatureCollection',
              features: r.wells.map((w) => ({
                type: 'Feature',
                properties: { status: w.worst_status },
                geometry: { type: 'Point', coordinates: [w.lon, w.lat] },
              })),
            },
          })
          map.addLayer({
            id: layerId,
            type: 'circle',
            source: sourceId,
            minzoom: 8,
            paint: {
              'circle-radius': 5,
              'circle-color': ['match', ['get', 'status'], 'ABOVE_PERMISSIBLE', THEME.danger, 'ABOVE_ACCEPTABLE', THEME.warn, THEME.water],
              'circle-stroke-width': 1.5,
              'circle-stroke-color': THEME.paper,
            },
          })
        }
        map.setLayoutProperty(layerId, 'visibility', visibleRef.current[site.module] ? 'visible' : 'none')
      } catch {
        // One site failing should not stop the others
      }
    }
    sites.forEach(addSite)
    return () => {
      cancelled = true
    }
  }, [ready, sites])

  // A clickable marker per site, coloured by module
  useEffect(() => {
    const map = mapRef.current
    if (!map || !ready) return
    markersRef.current.forEach((m) => m.remove())
    markersRef.current = sites.map((site) => {
      const el = document.createElement('button')
      el.type = 'button'
      el.className = 'site-marker'
      el.setAttribute('aria-label', `Fly to ${site.name}`)
      el.style.setProperty('--c', MODULES[site.module].color)
      el.innerHTML = `<span class="site-marker-dot"></span><span class="site-marker-label"></span>`
      ;(el.querySelector('.site-marker-label') as HTMLElement).textContent = site.name.replace(/\s*\((Demo|Test copy)\)$/, '')
      el.addEventListener('click', (e) => {
        e.stopPropagation()
        flyToSite(site)
      })
      return new maplibregl.Marker({ element: el, anchor: 'left', offset: [-10, 0] }).setLngLat([site.lon, site.lat]).addTo(map)
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, sites])

  // Show or hide each module's detail layers
  const visibleRef = useRef(visible)
  visibleRef.current = visible
  useEffect(() => {
    const map = mapRef.current
    if (!map || !ready) return
    // Only touch layers that exist; the style may still be loading sites
    for (const layer of map.getStyle()?.layers ?? []) {
      for (const m of MODULE_ORDER) {
        if (layer.id.startsWith(LAYER_PREFIX[m])) map.setLayoutProperty(layer.id, 'visibility', visible[m] ? 'visible' : 'none')
      }
    }
  }, [visible, ready])

  function flyToSite(site: SiteInfo) {
    setActive(site)
    mapRef.current?.flyTo({ center: [site.lon, site.lat], zoom: FLY_ZOOM[site.module], pitch: 62, bearing: -20, duration: 3200, curve: 1.5 })
    if (!headlines[site.id]) {
      loadHeadline(site)
        .then((h) => setHeadlines((prev) => ({ ...prev, [site.id]: h })))
        .catch(() => setHeadlines((prev) => ({ ...prev, [site.id]: 'error' })))
    }
    // Real-time conditions (Open-Meteo) for better situational accuracy.
    setRealtimeLoading(true)
    apiFetch<any>(`/api/live/realtime?site=${encodeURIComponent(site.id)}`)
      .then((d) => setRealtime(d))
      .catch(() => setRealtime({ error: 'Real-time data unavailable' }))
      .finally(() => setRealtimeLoading(false))
  }

  const goHome = () => {
    setActive(null)
    setRealtime(null)
    mapRef.current?.flyTo({ ...HOME, duration: 2400 })
  }

  const openWorkspace = (site: SiteInfo) => {
    setSelectedSiteId(site.id)
    navigate(MODULES[site.module].path)
  }

  const headline = active ? headlines[active.id] : undefined

  return (
    <div className="relative lg:h-[calc(100dvh-3.5rem)] lg:min-h-[600px] lg:overflow-hidden">
      <div className="relative h-[62vh] lg:absolute lg:inset-0 lg:h-auto">
        {/* MapLibre's stylesheet forces position: relative on the map element, so it fills a positioned box */}
        <div className="absolute inset-0 z-0">
          <div ref={containerRef} className="h-full w-full bg-paper" />
        </div>
        {webglFailed && (
          <div className="absolute inset-0 flex items-center justify-center p-6 text-center text-muted">
            The 3D globe needs WebGL, which this browser has turned off. The site list still works.
          </div>
        )}
      </div>

      <aside className="glass relative z-10 m-3 space-y-5 p-5 lg:absolute lg:bottom-4 lg:left-4 lg:top-4 lg:m-0 lg:w-[360px] lg:overflow-y-auto">
        {active ? (
          <div className="space-y-4">
            <button type="button" onClick={goHome} className="text-sm font-medium text-muted hover:text-ink">
              Back to all sites
            </button>
            <div>
              <p className={`text-sm font-semibold ${MODULES[active.module].text}`}>
                {MODULES[active.module].name}, {MODULES[active.module].subject.toLowerCase()}
              </p>
              <h1 className="mt-1 text-2xl font-bold">{active.name}</h1>
              {active.region && <p className="text-sm text-muted">{active.region}</p>}
            </div>
            {active.synthetic && <DemoDataLine />}
            <div aria-live="polite">
              {headline === undefined && <p className="text-sm text-muted">Loading the latest result…</p>}
              {headline === 'error' && <p className="text-sm text-danger">The result could not be loaded. Open the workspace to try again.</p>}
              {headline && headline !== 'error' && (
                <div>
                  <div className="readout text-5xl">{headline.figure}</div>
                  <p className="mt-1 text-sm text-muted">{headline.text}</p>
                </div>
              )}
            </div>
            <p className="note">{MODULES[active.module].limitation}</p>

            <div className="rounded border border-line bg-raised p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold uppercase tracking-wide text-muted">Real-time conditions (live)</p>
                <span className="text-[10px] text-muted">{realtime?.observed_at ? new Date(realtime.observed_at).toLocaleString() : ''}</span>
              </div>
              {realtimeLoading && <p className="text-sm text-muted">Loading real-time data…</p>}
              {!realtimeLoading && realtime?.error && <p className="text-sm text-danger">{String(realtime.error)}</p>}
              {!realtimeLoading && realtime && !realtime.error && (
                <div className="grid grid-cols-2 gap-2 text-sm">
                  <div><span className="text-muted">Temp</span><div className="font-semibold">{realtime.weather?.temperature_2m ?? '—'}°C</div></div>
                  <div><span className="text-muted">Humidity</span><div className="font-semibold">{realtime.weather?.relative_humidity_2m ?? '—'}%</div></div>
                  <div><span className="text-muted">Wind</span><div className="font-semibold">{realtime.weather?.wind_speed_10m ?? '—'} km/h</div></div>
                  <div><span className="text-muted">PM2.5</span><div className="font-semibold">{realtime.air_quality?.current?.pm2_5 ?? realtime.air_quality?.latest_pm2_5?.value ?? '—'} µg/m³</div></div>
                  <div><span className="text-muted">PM10</span><div className="font-semibold">{realtime.air_quality?.current?.pm10 ?? realtime.air_quality?.latest_pm10?.value ?? '—'} µg/m³</div></div>
                  <div><span className="text-muted">NO₂</span><div className="font-semibold">{realtime.air_quality?.current?.nitrogen_dioxide ?? realtime.air_quality?.latest_no2?.value ?? '—'} µg/m³</div></div>
                </div>
              )}
              <p className="text-[11px] text-muted">Source: Open-Meteo real-time (weather + air quality) for this site&apos;s coordinates.</p>
            </div>

            <button type="button" onClick={() => openWorkspace(active)} className="btn-primary w-full">
              Open in {MODULES[active.module].name}
            </button>
          </div>
        ) : (
          <>
            <div>
              <h1 className="text-2xl font-bold">Explore the sites</h1>
              <p className="mt-1 text-sm text-muted">
                Pick a site to fly to it. Each one is checked by a single module, in that module&apos;s own units.
              </p>
            </div>
            {sites.length === 0 && <p className="text-sm text-muted">Loading sites…</p>}
            {MODULE_ORDER.map((m) => {
              const list = sites.filter((s) => s.module === m)
              if (list.length === 0) return null
              return (
                <section key={m} aria-labelledby={`group-${m}`}>
                  <div className="flex items-center justify-between gap-2">
                    <h2 id={`group-${m}`} className="flex items-center gap-2 text-base font-bold">
                      <span className="h-3 w-3 rounded-sm" style={{ background: MODULES[m].color }} aria-hidden="true" />
                      {MODULES[m].name}
                      <span className="text-sm font-normal text-muted">{MODULES[m].subject}</span>
                    </h2>
                    <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-muted">
                      <input type="checkbox" checked={visible[m]} onChange={(e) => setVisible((v) => ({ ...v, [m]: e.target.checked }))} />
                      On map
                    </label>
                  </div>
                  <ul className="mt-2 divide-y divide-line rounded border border-line">
                    {list.map((s) => (
                      <li key={s.id}>
                        <button type="button" onClick={() => flyToSite(s)} className="block w-full px-3 py-2 text-left hover:bg-raised">
                          <span className="block text-sm font-medium">{s.name}</span>
                          {s.region && <span className="block text-xs text-muted">{s.region}</span>}
                        </button>
                      </li>
                    ))}
                  </ul>
                </section>
              )
            })}
            <p className="text-xs text-muted">
              Terrain height is exaggerated 1.5 times. Drag to move, right-drag or two-finger drag to tilt. Prefer numbers?{' '}
              <Link to="/overview" className="link">See the overview</Link>.
            </p>
          </>
        )}
      </aside>
    </div>
  )
}
