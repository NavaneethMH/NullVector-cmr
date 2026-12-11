import { useState } from 'react'
import { API_BASE } from '../api/client'
import { EvidenceBadge } from '../components/EvidenceBadge'
import { Evidence } from '../types'

interface TerraScanResult {
  filename: string
  confirmed_location: { lat: number; lon: number }
  screening_indicators: { indicator: string; status: string; note: string }[]
  nearest_site_context: { site_id: string | null; name: string | null; module: string | null; distance_km: number | null }
  evidence: Evidence
}

export function TerraScan() {
  const [file, setFile] = useState<File | null>(null)
  const [lat, setLat] = useState<string>('12.9716')
  const [lon, setLon] = useState<string>('77.5946')
  const [confirmed, setConfirmed] = useState<boolean>(false)
  const [result, setResult] = useState<TerraScanResult | null>(null)
  const [error, setError] = useState<string | null>(null)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    if (!file) {
      setError('Choose a photo to screen.')
      return
    }
    const form = new FormData()
    form.append('file', file)
    form.append('lat', lat)
    form.append('lon', lon)
    form.append('location_confirmed', String(confirmed))

    try {
      const res = await fetch(`${API_BASE}/api/terrascan/screen`, { method: 'POST', body: form })
      if (!res.ok) {
        const err = await res.json().catch(() => ({ detail: `HTTP ${res.status}` }))
        throw new Error(err.detail || 'Screening failed')
      }
      setResult(await res.json())
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Screening failed')
    }
  }

  return (
    <div className="max-w-3xl mx-auto px-4 py-8 sm:px-6 space-y-8">
      <div>
        <h1 className="text-3xl font-bold">TerraScan</h1>
        <p className="mt-1 text-muted">
          Upload a photo from the field and confirm where it was taken. TerraScan describes what it can see and tells you
          which monitored site is nearest.
        </p>
        <p className="note mt-3">A photo cannot measure methane or groundwater chemistry. Use it to decide where to look, not as a result.</p>
      </div>

      <form onSubmit={submit} className="panel p-5 space-y-4">
        <div>
          <label htmlFor="ts-photo" className="label">Photo</label>
          <input id="ts-photo" type="file" accept="image/*" onChange={(e) => setFile(e.target.files?.[0] || null)} className="block text-sm file:mr-3 file:rounded-md file:border file:border-line file:bg-white file:px-3 file:py-1.5 file:text-sm file:font-semibold file:text-ink hover:file:border-ink/40" />
          <p className="mt-1 text-xs text-muted">JPG, PNG or WEBP, up to 10 MB.</p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="block text-sm font-medium text-ink">
            Latitude
            <input type="text" value={lat} onChange={(e) => setLat(e.target.value)} className="field mt-1" />
          </label>
          <label className="block text-sm font-medium text-ink">
            Longitude
            <input type="text" value={lon} onChange={(e) => setLon(e.target.value)} className="field mt-1" />
          </label>
        </div>
        <label className="flex items-center gap-2 text-sm text-ink">
          <input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />
          These coordinates are where the photo was taken.
        </label>
        {error && <p className="text-sm text-[#A61B1B]" role="alert">{error}</p>}
        <button type="submit" className="btn-primary">
          Screen photo
        </button>
      </form>

      {result && (
        <div className="panel p-5 space-y-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="text-xl font-bold">Screening result</h2>
              <p className="text-sm text-muted">{result.filename}</p>
            </div>
            <EvidenceBadge evidence={result.evidence} />
          </div>
          {result.nearest_site_context.site_id && (
            <div className="note">
              Nearest monitored site: <strong>{result.nearest_site_context.name}</strong> ({result.nearest_site_context.module}, {result.nearest_site_context.distance_km} km away)
            </div>
          )}
          <div className="divide-y divide-line text-sm">
            {result.screening_indicators.map((ind) => (
              <div key={ind.indicator} className="py-3">
                <div className="flex flex-wrap items-baseline justify-between gap-2"><span className="font-semibold text-ink">{ind.indicator}</span> <span className="text-sm text-methane">{ind.status}</span></div>
                <div className="text-sm text-muted">{ind.note}</div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
