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
      setError('Please select a photograph first.')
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
    <div className="max-w-4xl mx-auto p-4 sm:p-6 space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">TerraScan — Visual Field Screening</h1>
        <p className="text-sm text-slate-600">
          Upload a field photograph, confirm its location, and retrieve nearby environmental context. Photographs cannot measure methane or groundwater chemistry.
        </p>
      </div>

      <form onSubmit={submit} className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
        <div>
          <label className="block text-sm font-medium text-slate-800 mb-1">Field Photograph (JPG, PNG, WEBP, max 10 MB)</label>
          <input type="file" accept="image/*" onChange={(e) => setFile(e.target.files?.[0] || null)} className="text-sm" />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="block text-xs font-medium text-slate-700">
            Latitude
            <input type="text" value={lat} onChange={(e) => setLat(e.target.value)} className="mt-1 w-full border border-slate-300 rounded px-2.5 py-1.5 text-sm" />
          </label>
          <label className="block text-xs font-medium text-slate-700">
            Longitude
            <input type="text" value={lon} onChange={(e) => setLon(e.target.value)} className="mt-1 w-full border border-slate-300 rounded px-2.5 py-1.5 text-sm" />
          </label>
        </div>
        <label className="flex items-center gap-2 text-xs text-slate-800">
          <input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />
          I confirm that these coordinates match the photograph location.
        </label>
        {error && <p className="text-xs text-red-700">{error}</p>}
        <button type="submit" className="px-4 py-2 rounded-lg text-sm font-semibold bg-teal-700 text-white hover:bg-teal-800">
          Run Visual Screening
        </button>
      </form>

      {result && (
        <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
          <div className="flex items-start justify-between gap-2">
            <h2 className="text-lg font-bold text-slate-900">Screening Report: {result.filename}</h2>
            <EvidenceBadge evidence={result.evidence} />
          </div>
          {result.nearest_site_context.site_id && (
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700">
              Nearest monitored site: <strong>{result.nearest_site_context.name}</strong> ({result.nearest_site_context.module}, {result.nearest_site_context.distance_km} km away)
            </div>
          )}
          <div className="divide-y divide-slate-100 text-sm">
            {result.screening_indicators.map((ind) => (
              <div key={ind.indicator} className="py-2">
                <div className="font-semibold text-slate-800">{ind.indicator} — <span className="text-xs text-amber-800">{ind.status}</span></div>
                <div className="text-xs text-slate-600">{ind.note}</div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
