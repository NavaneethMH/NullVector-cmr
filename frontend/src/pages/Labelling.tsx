import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { apiFetch } from '../api/client'
import { ErrorState, LoadingState } from '../components/States'
import { useAuth } from '../context/AuthContext'
import { EOX_ATTRIBUTION, EOX_S2_URL } from '../lib/basemap'
import { isSupabaseConfigured } from '../lib/supabase'
import { THEME } from '../lib/theme'

// Close-up imagery: Esri World Imagery is sharper than Sentinel-2, so people can tell classes apart
const ESRI_IMAGERY = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'
const ESRI_IMAGERY_CREDIT = 'Imagery &copy; Esri, Maxar, Earthstar Geographics'

const CLASSES = [
  { id: 'mining_disturbed', name: 'Mining or disturbed ground' },
  { id: 'natural_barren', name: 'Natural bare ground or rock' },
  { id: 'tree_cover', name: 'Trees' },
  { id: 'shrub_grass', name: 'Shrub or grass' },
  { id: 'cropland', name: 'Cropland' },
  { id: 'built_up', name: 'Buildings or roads' },
  { id: 'water', name: 'Water' },
  { id: 'unsure', name: "Can't tell" },
] as const
const SPLITS = ['train', 'validation', 'test'] as const

interface Point { point_id: string; lat: number; lon: number; labels_so_far: number }
interface Progress {
  candidates: number
  points_with_any_label: number
  verified: Record<string, Record<string, number>>
  disagreements: number
  needed_per_class_per_split: number
  ready_to_train: boolean
}

export function Labelling() {
  const { isDemoMode } = useAuth()
  // Labels must come from real, different people, so demo visitors cannot save them
  const canLabel = isSupabaseConfigured && !isDemoMode
  const [point, setPoint] = useState<Point | null>(null)
  const [progress, setProgress] = useState<Progress | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const mapEl = useRef<HTMLDivElement | null>(null)
  const mapRef = useRef<L.Map | null>(null)
  const markRef = useRef<L.LayerGroup | null>(null)

  const load = useCallback(() => {
    setError(null)
    apiFetch<Point>('/api/mineregen/labelling/next').then(setPoint).catch((e: Error) => setError(e.message))
    apiFetch<Progress>('/api/mineregen/labelling/progress').then(setProgress).catch((e: Error) => setError(e.message))
  }, [])
  useEffect(load, [load])

  useEffect(() => {
    if (!mapEl.current || mapRef.current) return
    const map = L.map(mapEl.current, { zoomControl: true, maxZoom: 19 })
    const esri = L.tileLayer(ESRI_IMAGERY, { attribution: ESRI_IMAGERY_CREDIT, maxZoom: 19 }).addTo(map)
    const s2 = L.tileLayer(EOX_S2_URL, { attribution: EOX_ATTRIBUTION, maxZoom: 19, maxNativeZoom: 17 })
    L.control.layers({ 'Close-up imagery (Esri)': esri, 'Sentinel-2 (2020)': s2 }, undefined, { position: 'topright' }).addTo(map)
    mapRef.current = map
    return () => {
      map.remove()
      mapRef.current = null
    }
  }, [])

  // Centre on the point and outline the 10 m Sentinel-2 pixel the model would read
  useEffect(() => {
    const map = mapRef.current
    if (!map || !point) return
    markRef.current?.remove()
    const dLat = 5 / 111_320
    const dLon = 5 / (111_320 * Math.cos((point.lat * Math.PI) / 180))
    markRef.current = L.layerGroup([
      L.rectangle([[point.lat - dLat, point.lon - dLon], [point.lat + dLat, point.lon + dLon]], { color: THEME.warn, weight: 2, fill: false }),
      L.circle([point.lat, point.lon], { radius: 60, color: THEME.ink, weight: 1, dashArray: '4 4', fill: false }),
    ]).addTo(map)
    map.setView([point.lat, point.lon], 17)
  }, [point])

  const save = useCallback(
    async (label: string) => {
      if (!point || !canLabel || saving) return
      setSaving(true)
      setMessage(null)
      try {
        await apiFetch(`/api/mineregen/labelling/${point.point_id}`, {
          method: 'POST',
          body: JSON.stringify({ label, imagery: 'Esri World Imagery (date varies by area)' }),
        })
        setMessage(`Saved ${point.point_id}.`)
        load()
      } catch (e) {
        setMessage(e instanceof Error ? e.message : 'The label could not be saved.')
      } finally {
        setSaving(false)
      }
    },
    [point, canLabel, saving, load],
  )

  // Number keys 1-8 choose a class
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return
      const i = Number(e.key) - 1
      if (i >= 0 && i < CLASSES.length) save(CLASSES[i].id)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [save])

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
      <header className="max-w-3xl space-y-2">
        <h1 className="text-3xl font-bold">Label land cover for MineRegen</h1>
        <p className="text-muted">
          Say what covers the ground in the yellow square: one 10 m Sentinel-2 pixel in the Ballari mining belt. Two
          different people label every point; it only counts when they agree. The class suggested by other maps is
          hidden on purpose.
        </p>
        <p className="note text-sm">
          The close-up imagery may not be from 2021, the year the model's data comes from. If the ground looks like it
          has changed, or you cannot tell, choose “Can't tell”.
        </p>
      </header>

      {error && <ErrorState message={error} onRetry={load} />}

      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <div className="space-y-2">
          <div className="relative h-[420px] overflow-hidden rounded-md border border-line">
            <div ref={mapEl} className="absolute inset-0" />
          </div>
          <p className="text-sm text-muted">
            {point ? `Point ${point.point_id} · ${point.lat.toFixed(5)}, ${point.lon.toFixed(5)}` : 'Loading the next point…'}
            {point && point.labels_so_far > 0 && ' · already labelled by one other person'}
          </p>
        </div>

        <section className="space-y-3" aria-label="Choose a class">
          {!canLabel && (
            <p className="note text-sm">
              Labelling needs real accounts: each label is saved under a signed-in person so two different people can be
              checked against each other. You can look at the points, but not save labels, on this copy.
            </p>
          )}
          <div className="grid gap-2">
            {CLASSES.map((c, i) => (
              <button
                key={c.id}
                type="button"
                className="btn-secondary justify-between text-left"
                disabled={!canLabel || !point || saving}
                onClick={() => save(c.id)}
                aria-keyshortcuts={String(i + 1)}
              >
                <span>{c.name}</span>
                <kbd className="text-xs text-muted" aria-hidden="true">{i + 1}</kbd>
              </button>
            ))}
          </div>
          {message && <p className="text-sm text-muted" role="status">{message}</p>}
        </section>
      </div>

      {progress ? (
        <section className="panel overflow-x-auto p-4 text-sm">
          <h2 className="font-bold">Progress toward training</h2>
          <p className="mt-1 text-muted">
            {progress.points_with_any_label} of {progress.candidates} points have at least one label;{' '}
            {progress.disagreements} have two labels that disagree. Training starts only when every class has{' '}
            {progress.needed_per_class_per_split} agreed points in each split.{' '}
            {progress.ready_to_train ? 'That is now met.' : 'Not yet met, so the model stays untrained.'}
          </p>
          <table className="mt-3 w-full text-left tabular-nums" aria-label="Verified points per class and split">
            <thead className="text-xs text-muted">
              <tr>
                <th className="py-1 pr-4 font-semibold">Class</th>
                {SPLITS.map((s) => <th key={s} className="pr-4 font-semibold capitalize">{s}</th>)}
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {CLASSES.filter((c) => c.id !== 'unsure').map((c) => (
                <tr key={c.id}>
                  <td className="py-1.5 pr-4">{c.name}</td>
                  {SPLITS.map((s) => {
                    const n = progress.verified[s]?.[c.id] ?? 0
                    return (
                      <td key={s} className={`pr-4 ${n >= progress.needed_per_class_per_split ? 'text-land' : 'text-muted'}`}>
                        {n} of {progress.needed_per_class_per_split}
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      ) : (
        !error && <LoadingState />
      )}

      <p className="text-sm">
        <Link to="/mineregen" className="link">Back to MineRegen</Link>
      </p>
    </div>
  )
}
