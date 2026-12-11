import { useEffect, useRef } from 'react'
import * as maplibregl from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import { API_BASE } from '../api/client'

export function Map3D() {
  const containerRef = useRef<HTMLDivElement | null>(null)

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
        },
        layers: [{ id: 'osm', type: 'raster', source: 'osm' }],
      },
      center: [76.9214, 15.1394],
      zoom: 12,
      pitch: 45,
      bearing: -15,
    })

    map.addControl(new maplibregl.NavigationControl(), 'top-right')

    map.on('load', async () => {
      try {
        const res = await fetch(`${API_BASE}/api/mineregen/change?site=mine-1`)
        if (res.ok) {
          const data = await res.json()
          map.addSource('mine-boundary', { type: 'geojson', data: data.boundary })
          map.addLayer({
            id: 'mine-boundary-fill',
            type: 'fill-extrusion',
            source: 'mine-boundary',
            paint: { 'fill-extrusion-color': '#0F766E', 'fill-extrusion-height': 80, 'fill-extrusion-opacity': 0.35 },
          })
        }
      } catch {
        // Ignore if backend unreachable
      }
    })

    return () => map.remove()
  }, [])

  return (
    <div className="max-w-7xl mx-auto p-4 space-y-3">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">3D GIS Prototype (MapLibre GL JS)</h1>
        <p className="text-sm text-slate-600">Interactive 3D pitch/bearing view of the Ballari mining boundary. Existing 2D Leaflet maps remain unchanged.</p>
      </div>
      <div ref={containerRef} className="w-full h-[500px] rounded-xl border border-slate-200 overflow-hidden" />
    </div>
  )
}
