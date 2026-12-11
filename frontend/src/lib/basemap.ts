import L from 'leaflet'

// Background maps for the module workspaces.
// "Satellite" is Sentinel-2 cloudless imagery (the same satellite family TerraSentinel reads),
// "Map" is a dark street map. Place names sit on their own layer above the data.
// Licences: EOX Sentinel-2 cloudless 2020 is CC BY-NC-SA 4.0 (non-commercial use);
// the Esri tiles are free to use with attribution for non-commercial use and need no key.
// (CARTO's tiles now need an API key: without one they draw a watermark.)

export type BasemapKind = 'satellite' | 'map'

export const EOX_S2_URL = 'https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless-2020_3857/default/g/{z}/{y}/{x}.jpg'
export const EOX_ATTRIBUTION =
  'Sentinel-2 cloudless 2020 by <a href="https://s2maps.eu">EOX IT Services GmbH</a> (contains modified Copernicus Sentinel data 2020)'
// Esri tile URLs put y before x
const ESRI = 'https://server.arcgisonline.com/ArcGIS/rest/services'
export const LABELS_URL = `${ESRI}/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}`
export const DARK_URL = `${ESRI}/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}`
export const DARK_LABELS_URL = `${ESRI}/Canvas/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}`
export const ESRI_ATTRIBUTION = 'Labels and street map &copy; <a href="https://www.esri.com">Esri</a>, HERE, Garmin, &copy; OpenStreetMap contributors'

const STORAGE_KEY = 'ts_basemap'

export function savedBasemap(): BasemapKind {
  return localStorage.getItem(STORAGE_KEY) === 'map' ? 'map' : 'satellite'
}

export function addBasemap(map: L.Map, initial: BasemapKind) {
  // Labels get their own pane above data layers, and never catch clicks
  const labelPane = map.createPane('labels')
  labelPane.style.zIndex = '450'
  labelPane.style.pointerEvents = 'none'

  const satellite = L.tileLayer(EOX_S2_URL, { attribution: EOX_ATTRIBUTION, maxZoom: 18, maxNativeZoom: 17 })
  const dark = L.tileLayer(DARK_URL, { attribution: ESRI_ATTRIBUTION, maxZoom: 18, maxNativeZoom: 16 })
  const darkLabels = L.tileLayer(DARK_LABELS_URL, { pane: 'labels', maxZoom: 18, maxNativeZoom: 16 })
  const labels = L.tileLayer(LABELS_URL, { attribution: ESRI_ATTRIBUTION, pane: 'labels', maxZoom: 18, opacity: 0.9 })

  let current: L.TileLayer | null = null
  const set = (kind: BasemapKind) => {
    current?.remove()
    current = (kind === 'satellite' ? satellite : dark).addTo(map)
    // Each background has its own names layer, drawn above the data
    if (kind === 'satellite') { darkLabels.remove(); labels.addTo(map) }
    else { labels.remove(); darkLabels.addTo(map) }
    localStorage.setItem(STORAGE_KEY, kind)
  }
  set(initial)

  // The workspace lays out its panels after the map is made, so re-measure whenever the
  // map's box changes size; otherwise Leaflet leaves part of the map without tiles.
  const resize = new ResizeObserver(() => map.invalidateSize())
  resize.observe(map.getContainer())
  map.on('unload', () => resize.disconnect())

  return { set }
}
