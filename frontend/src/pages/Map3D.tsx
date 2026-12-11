import { useEffect, useRef, useState } from 'react'
import * as maplibregl from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import { apiFetch } from '../api/client'
import { useRegion } from '../context/RegionContext'
import { SiteInfo } from '../types'

// Every site's layer id starts with its module's prefix, so the toggles can find them
const LAYER_PREFIX: Record<SiteInfo['module'], string> = {
  aquatrace: 'aqua-wells-',
  methanemap: 'methane-pixel-',
  mineregen: 'mine-boundary-',
}

export function Map3D() {
  const { sites, selectedSiteId, setSelectedSiteId } = useRegion()
  const containerRef = useRef<HTMLDivElement | null>(null)
  const mapRef = useRef<maplibregl.Map | null>(null)
  const [showAqua, setShowAqua] = useState(true)
  const [showMethane, setShowMethane] = useState(true)
  const [showMine, setShowMine] = useState(true)
  const [mapReady, setMapReady] = useState(false)

  useEffect(() => {
    if (!containerRef.current) return
    const map = new maplibregl.Map({
      container: containerRef.current,
      style: {
        version: 8,
        sources: {
          osm: {
            type: 'raster',
            tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
            tileSize: 256,
            attribution: '&copy; OpenStreetMap contributors',
          },
          terrainDem: {
            type: 'raster-dem',
            tiles: ['https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'],
            tileSize: 256,
            encoding: 'terrarium',
            attribution: 'AWS Terrain Tiles',
          },
        },
        terrain: { source: 'terrainDem', exaggeration: 1.5 },
        layers: [{ id: 'osm', type: 'raster', source: 'osm' }],
      },
      center: [76.9214, 15.1394],
      zoom: 11,
      pitch: 50,
      bearing: -15,
    })

    map.addControl(new maplibregl.NavigationControl(), 'top-right')
    mapRef.current = map
    map.on('load', () => setMapReady(true))

    return () => {
      map.remove()
      mapRef.current = null
      setMapReady(false)
    }
  }, [])

  // Draw every site in the list. Runs again if the list arrives after the map.
  useEffect(() => {
    const map = mapRef.current
    if (!map || !mapReady) return
    let cancelled = false

    const addSite = async (site: SiteInfo) => {
      const sourceId = `site-${site.id}`
      if (map.getSource(sourceId)) return // already drawn
      const q = `?site=${encodeURIComponent(site.id)}`
      try {
        if (site.module === 'mineregen') {
          const mine = await apiFetch<{ boundary: GeoJSON.FeatureCollection }>(`/api/mineregen/change${q}`)
          if (cancelled || map.getSource(sourceId)) return
          map.addSource(sourceId, { type: 'geojson', data: mine.boundary })
          map.addLayer({
            id: `${LAYER_PREFIX.mineregen}${site.id}`,
            type: 'fill-extrusion',
            source: sourceId,
            paint: { 'fill-extrusion-color': '#4A7A2B', 'fill-extrusion-height': 80, 'fill-extrusion-opacity': 0.35 },
          })
        } else if (site.module === 'methanemap') {
          const methane = await apiFetch<{ site_geojson: GeoJSON.FeatureCollection }>(`/api/methanemap/series${q}`)
          if (cancelled || map.getSource(sourceId)) return
          map.addSource(sourceId, { type: 'geojson', data: methane.site_geojson })
          map.addLayer({
            id: `${LAYER_PREFIX.methanemap}${site.id}`,
            type: 'fill',
            source: sourceId,
            paint: { 'fill-color': '#A85B12', 'fill-opacity': 0.25 },
          })
        } else {
          const aqua = await apiFetch<{ wells: { well_id: string; lat: number; lon: number; worst_status: string }[] }>(`/api/aquatrace/wells${q}`)
          if (cancelled || map.getSource(sourceId)) return
          const fc: GeoJSON.FeatureCollection = {
            type: 'FeatureCollection',
            features: aqua.wells.map((w) => ({
              type: 'Feature',
              properties: { well_id: w.well_id, status: w.worst_status },
              geometry: { type: 'Point', coordinates: [w.lon, w.lat] },
            })),
          }
          map.addSource(sourceId, { type: 'geojson', data: fc })
          map.addLayer({
            id: `${LAYER_PREFIX.aquatrace}${site.id}`,
            type: 'circle',
            source: sourceId,
            paint: { 'circle-radius': 6, 'circle-color': '#1D6AA8', 'circle-stroke-width': 1.5, 'circle-stroke-color': '#ffffff' },
          })
        }
        applyVisibility()
      } catch {
        // One site failing to load should not stop the others from drawing
      }
    }

    sites.forEach(addSite)
    return () => { cancelled = true }
  }, [mapReady, sites])

  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    const site = sites.find((s) => s.id === selectedSiteId)
    if (site) {
      map.flyTo({ center: [site.lon, site.lat], zoom: 12, duration: 900 })
    }
  }, [selectedSiteId, sites])

  // Show or hide each module's layers, for every site
  // A ref always holds the latest checkbox values, even inside a fetch that started earlier
  const visibleRef = useRef<Record<SiteInfo['module'], boolean>>({ aquatrace: true, methanemap: true, mineregen: true })
  visibleRef.current = { aquatrace: showAqua, methanemap: showMethane, mineregen: showMine }

  function applyVisibility() {
    const map = mapRef.current
    if (!map) return
    const visible = visibleRef.current
    for (const layer of map.getStyle().layers ?? []) {
      for (const module of Object.keys(LAYER_PREFIX) as SiteInfo['module'][]) {
        if (layer.id.startsWith(LAYER_PREFIX[module])) {
          map.setLayoutProperty(layer.id, 'visibility', visible[module] ? 'visible' : 'none')
        }
      }
    }
  }

  useEffect(applyVisibility, [showAqua, showMethane, showMine])

  return (
    <div className="max-w-7xl mx-auto px-4 py-8 sm:px-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold">3D map</h1>
          <p className="mt-1 text-muted">All three demo regions on terrain, with height exaggerated 1.5×. The regions use synthetic data.</p>
        </div>
        <select
          aria-label="Select region"
          value={selectedSiteId}
          onChange={(e) => setSelectedSiteId(e.target.value)}
          className="field w-auto"
        >
          {sites.map((s) => (
            <option key={s.id} value={s.id}>{s.name}</option>
          ))}
        </select>
      </div>

      <fieldset className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm">
        <legend className="sr-only">Layers</legend>
        <label className="inline-flex items-center gap-1.5 cursor-pointer">
          <input type="checkbox" checked={showAqua} onChange={(e) => setShowAqua(e.target.checked)} />
          <span className="h-3 w-3 rounded-full bg-water" aria-hidden="true" /> AquaTrace wells
        </label>
        <label className="inline-flex items-center gap-1.5 cursor-pointer">
          <input type="checkbox" checked={showMethane} onChange={(e) => setShowMethane(e.target.checked)} />
          <span className="h-3 w-3 rounded-sm bg-methane/60" aria-hidden="true" /> MethaneMap pixel (about 5.5 × 7 km)
        </label>
        <label className="inline-flex items-center gap-1.5 cursor-pointer">
          <input type="checkbox" checked={showMine} onChange={(e) => setShowMine(e.target.checked)} />
          <span className="h-3 w-3 rounded-sm bg-land/60" aria-hidden="true" /> MineRegen boundary
        </label>
      </fieldset>

      <div ref={containerRef} className="w-full h-[500px] rounded-md border border-line overflow-hidden" />
    </div>
  )
}
