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
            paint: { 'fill-extrusion-color': '#0F766E', 'fill-extrusion-height': 80, 'fill-extrusion-opacity': 0.35 },
          })
        }
        if (methaneRes.ok) {
          const methane = await methaneRes.json()
          map.addSource('methane-site', { type: 'geojson', data: methane.site_geojson })
          map.addLayer({
            id: 'methane-pixel-fill',
            type: 'fill',
            source: 'methane-site',
            paint: { 'fill-color': '#B45309', 'fill-opacity': 0.25 },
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
            paint: { 'circle-radius': 6, 'circle-color': '#2563EB', 'circle-stroke-width': 1.5, 'circle-stroke-color': '#ffffff' },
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
    <div className="max-w-7xl mx-auto p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">3D GIS & Multi-Region View</h1>
          <p className="text-sm text-slate-600">MapLibre GL JS with AWS Terrain DEM. All 3 demo regions remain clearly labelled SYNTHETIC.</p>
        </div>
        <select
          aria-label="Select region"
          value={selectedSiteId}
          onChange={(e) => setSelectedSiteId(e.target.value)}
          className="border border-slate-300 rounded-lg px-3 py-1.5 text-sm bg-white"
        >
          {sites.map((s) => (
            <option key={s.id} value={s.id}>{s.name}</option>
          ))}
        </select>
      </div>

      <div className="flex flex-wrap gap-4 text-xs bg-white p-3 rounded-lg border border-slate-200">
        <label className="inline-flex items-center gap-1.5 cursor-pointer">
          <input type="checkbox" checked={showAqua} onChange={(e) => setShowAqua(e.target.checked)} />
          AquaTrace Wells (SYNTHETIC)
        </label>
        <label className="inline-flex items-center gap-1.5 cursor-pointer">
          <input type="checkbox" checked={showMethane} onChange={(e) => setShowMethane(e.target.checked)} />
          MethaneMap Pixel (~5.5×7 km)
        </label>
        <label className="inline-flex items-center gap-1.5 cursor-pointer">
          <input type="checkbox" checked={showMine} onChange={(e) => setShowMine(e.target.checked)} />
          MineRegen Boundary
        </label>
      </div>

      <div ref={containerRef} className="w-full h-[500px] rounded-xl border border-slate-200 overflow-hidden" />
    </div>
  )
}
