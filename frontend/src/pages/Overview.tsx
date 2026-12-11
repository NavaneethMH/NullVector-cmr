import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { apiFetch } from '../api/client'
import { EvidenceBadge } from '../components/EvidenceBadge'
import { ErrorState, LoadingState } from '../components/States'
import { SyntheticBanner } from '../components/SyntheticBanner'
import { useMode } from '../context/ModeContext'
import { Evidence, Intervention } from '../types'

interface OverviewData {
  modules: {
    aquatrace: { site: string; name: string; total_wells: number; exceeding_wells: number; unit: string; evidence_class: string }
    methanemap: { site: string; name: string; anomaly_count: number; valid_days: number; unit: string; evidence_class: string }
    mineregen: { site: string; name: string; loss_ha: number; gain_ha: number; unit: string; evidence_class: string }
  }
  top_interventions: Intervention[]
  default_budget: number
  evidence: Evidence
}

export function Overview() {
  const { mode } = useMode()
  const [data, setData] = useState<OverviewData | null>(null)
  const [error, setError] = useState<string | null>(null)

  const load = () => {
    setError(null)
    apiFetch<OverviewData>('/api/dashboard/overview')
      .then(setData)
      .catch((e) => setError(e.message))
  }

  useEffect(() => { load() }, [])

  if (error) return <div className="max-w-7xl mx-auto p-4"><ErrorState message={error} onRetry={load} /></div>
  if (!data) return <div className="max-w-7xl mx-auto p-4"><LoadingState /></div>

  const { aquatrace, methanemap, mineregen } = data.modules

  return (
    <div>
      <SyntheticBanner show={data.evidence.class === 'SYNTHETIC'} />
      <div className="max-w-7xl mx-auto p-4 sm:p-6 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">Overview Dashboard</h1>
            <p className="text-sm text-slate-600">
              {mode === 'public'
                ? 'Three separate environmental checks for our demonstration regions, plus top-ranked actions.'
                : 'Module-specific metrics in native units (never combined into a single pollution score).'}
            </p>
          </div>
          <EvidenceBadge evidence={data.evidence} />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Link to="/aquatrace" className="block p-5 bg-white rounded-xl border border-slate-200 hover:border-teal-700 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-teal-800">AquaTrace</span>
              <span className="text-xs px-2 py-0.5 rounded bg-amber-100 text-amber-900 font-medium">{aquatrace.evidence_class}</span>
            </div>
            <div className="text-2xl font-bold text-slate-900">{aquatrace.exceeding_wells} / {aquatrace.total_wells}</div>
            <p className="text-sm text-slate-600">
              {mode === 'public'
                ? 'Wells above drinking-water limits in the demo region.'
                : `Wells exceeding BIS IS 10500:2012 (${aquatrace.unit}).`}
            </p>
            <div className="text-xs font-semibold text-teal-700">Open AquaTrace →</div>
          </Link>

          <Link to="/methanemap" className="block p-5 bg-white rounded-xl border border-slate-200 hover:border-teal-700 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-teal-800">MethaneMap</span>
              <span className="text-xs px-2 py-0.5 rounded bg-amber-100 text-amber-900 font-medium">{methanemap.evidence_class}</span>
            </div>
            <div className="text-2xl font-bold text-slate-900">{methanemap.anomaly_count} / {methanemap.valid_days}</div>
            <p className="text-sm text-slate-600">
              {mode === 'public'
                ? 'Unusual methane days observed in the landfill area (signal to check, not proof).'
                : `Potential anomaly days out of ${methanemap.valid_days} valid days (${methanemap.unit}).`}
            </p>
            <div className="text-xs font-semibold text-teal-700">Open MethaneMap →</div>
          </Link>

          <Link to="/mineregen" className="block p-5 bg-white rounded-xl border border-slate-200 hover:border-teal-700 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-teal-800">MineRegen</span>
              <span className="text-xs px-2 py-0.5 rounded bg-amber-100 text-amber-900 font-medium">{mineregen.evidence_class}</span>
            </div>
            <div className="text-2xl font-bold text-slate-900">{mineregen.loss_ha} ha lost</div>
            <p className="text-sm text-slate-600">
              {mode === 'public'
                ? `About ${mineregen.loss_ha} hectares lost green cover; ${mineregen.gain_ha} ha gained.`
                : `NDVI loss: ${mineregen.loss_ha} ha · gain: ${mineregen.gain_ha} ha (${mineregen.unit}).`}
            </p>
            <div className="text-xs font-semibold text-teal-700">Open MineRegen →</div>
          </Link>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-slate-900">Top Recommended Interventions</h2>
            <Link to="/optimise" className="text-sm font-semibold text-teal-700 hover:underline">
              Adjust budget & weights →
            </Link>
          </div>
          <div className="divide-y divide-slate-100">
            {data.top_interventions.map((it) => (
              <div key={it.id} className="py-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="font-medium text-slate-900 text-sm">{it.name}</div>
                  <div className="text-xs text-slate-600">{it.module} · {it.reason}</div>
                </div>
                <div className="text-sm font-semibold text-slate-900 tabular-nums">
                  ₹{it.cost_inr.toLocaleString('en-IN')}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
