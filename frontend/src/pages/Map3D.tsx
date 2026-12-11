import { useEffect, useRef, useState } from 'react'
import * as maplibregl from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import { API_BASE } from '../api/client'
import { useRegion } from '../context/RegionContext'

export function Map3D() {
  const { sites, selectedSiteId, setSelectedSiteId } = useRegion()
  const containerRef = useRef<HTMLDivElement | null>(null)
  const mapRef = useRef<maplibregl.Map | null>(null)
  const [showAqua, setShowAqua] = useState(true)
  const [showMethane, setShowMethane] = useState(true)
  const [showMine, setShowMine] = useState(true)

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

    map.on('load', async () => {
      try {
        const [mineRes, methaneRes, aquaRes] = await Promise.all([
          fetch(`${API_BASE}/api/mineregen/change?site=mine-1`),
          fetch(`${API_BASE}/api/methanemap/series?site=methane-1`),
          fetch(`${API_BASE}/api/aquatrace/wells?site=aqua-1`),
        ])
        if (mineRes.ok) {
          const mine = await mineRes.json()
          map.addSource('mine-boundary', { type: 'geojson', data: mine.boundary })
          map.addLayer({
            id: 'mine-boundary-fill',
            type: 'fill-extrusion',
            source: 'mine-boundary',
            paint: { 'fill-extrusion-color': '#4A7A2B', 'fill-extrusion-height': 80, 'fill-extrusion-opacity': 0.35 },
          })
        }
        if (methaneRes.ok) {
          const methane = await methaneRes.json()
          map.addSource('methane-site', { type: 'geojson', data: methane.site_geojson })
          map.addLayer({
            id: 'methane-pixel-fill',
            type: 'fill',
            source: 'methane-site',
            paint: { 'fill-color': '#A85B12', 'fill-opacity': 0.25 },
          })
        }
        if (aquaRes.ok) {
          const aqua = await aquaRes.json()
          const fc: GeoJSON.FeatureCollection = {
            type: 'FeatureCollection',
            features: aqua.wells.map((w: { well_id: string; lat: number; lon: number; worst_status: string }) => ({
              type: 'Feature',
              properties: { well_id: w.well_id, status: w.worst_status },
              geometry: { type: 'Point', coordinates: [w.lon, w.lat] },
            })),
          }
          map.addSource('aqua-wells', { type: 'geojson', data: fc })
          map.addLayer({
            id: 'aqua-wells-circle',
            type: 'circle',
            source: 'aqua-wells',
            paint: { 'circle-radius': 6, 'circle-color': '#1D6AA8', 'circle-stroke-width': 1.5, 'circle-stroke-color': '#ffffff' },
          })
        }
      } catch {
        // Graceful fallback if offline
      }
    })

    return () => {
      map.remove()
      mapRef.current = null
    }
  }, [])

  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    const site = sites.find((s) => s.id === selectedSiteId)
    if (site) {
      map.flyTo({ center: [site.lon, site.lat], zoom: 12, duration: 900 })
    }
  }, [selectedSiteId, sites])

  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    if (map.getLayer('aqua-wells-circle')) map.setLayoutProperty('aqua-wells-circle', 'visibility', showAqua ? 'visible' : 'none')
    if (map.getLayer('methane-pixel-fill')) map.setLayoutProperty('methane-pixel-fill', 'visibility', showMethane ? 'visible' : 'none')
    if (map.getLayer('mine-boundary-fill')) map.setLayoutProperty('mine-boundary-fill', 'visibility', showMine ? 'visible' : 'none')
  }, [showAqua, showMethane, showMine])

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
