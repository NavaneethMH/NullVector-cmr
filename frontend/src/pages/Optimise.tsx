import { useEffect, useState } from 'react'
import { apiFetch } from '../api/client'
import { EvidenceBadge } from '../components/EvidenceBadge'
import { ErrorState, LoadingState } from '../components/States'
import { useMode } from '../context/ModeContext'
import { Evidence, Intervention } from '../types'

interface AllocateResponse {
  budget: number
  total_cost: number
  remaining_budget: number
  utilisation_pct?: number
  module_breakdown?: Record<string, { count: number; cost_inr: number }>
  total_score: number
  normalised_weights: Record<string, number>
  selected: Intervention[]
  not_selected: Intervention[]
  message: string | null
  evidence: Evidence
}

export function Optimise() {
  const { mode } = useMode()
  const [budget, setBudget] = useState<number>(2500000)
  const [weights, setWeights] = useState({ urgency: 3, impact: 3, confidence: 2, feasibility: 2 })
  const [result, setResult] = useState<AllocateResponse | null>(null)
  const [error, setError] = useState<string | null>(null)

  const runAllocate = (b: number, w: typeof weights) => {
    setError(null)
    apiFetch<AllocateResponse>('/api/optimisation/allocate', {
      method: 'POST',
      body: JSON.stringify({ budget: b, weights: w }),
    })
      .then(setResult)
      .catch((e) => setError(e.message))
  }

  useEffect(() => {
    const t = setTimeout(() => runAllocate(budget, weights), 300)
    return () => clearTimeout(t)
  }, [budget, weights])

  if (error) return <div className="max-w-7xl mx-auto p-4"><ErrorState message={error} onRetry={() => runAllocate(budget, weights)} /></div>
  if (!result) return <div className="max-w-7xl mx-auto p-4"><LoadingState /></div>

  const pctUsed = result.budget > 0 ? Math.min(100, Math.round((result.total_cost / result.budget) * 100)) : 0

  return (
    <div className="max-w-7xl mx-auto p-4 sm:p-6 space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Intervention Optimisation Engine</h1>
          <p className="text-sm text-slate-600">
            {mode === 'public'
              ? 'Adjust the available budget and priorities to see which environmental actions fit best.'
              : 'Weighted-sum MCDA + 0/1 Knapsack across all three modules.'}
          </p>
        </div>
        <EvidenceBadge evidence={result.evidence} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-4 bg-white rounded-xl border border-slate-200 p-5 space-y-4">
          <div>
            <label className="block text-sm font-semibold text-slate-800 mb-1">
              Available Budget (INR)
            </label>
            <input
              type="number"
              min={0}
              step={50000}
              value={budget}
              onChange={(e) => setBudget(Math.max(0, Number(e.target.value)))}
              className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm tabular-nums"
            />
          </div>

          <div className="space-y-3 pt-2 border-t border-slate-100">
            <div className="text-sm font-semibold text-slate-800">Priority Weights</div>
            {(['urgency', 'impact', 'confidence', 'feasibility'] as const).map((k) => (
              <div key={k} className="space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="capitalize font-medium text-slate-700">{k}</span>
                  <span className="tabular-nums text-slate-500">
                    {weights[k]} ({Math.round((result.normalised_weights[k] || 0) * 100)}%)
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={5}
                  step={1}
                  value={weights[k]}
                  onChange={(e) => setWeights({ ...weights, [k]: Number(e.target.value) })}
                  className="w-full"
                />
              </div>
            ))}
          </div>

          <div className="pt-3 border-t border-slate-100 space-y-2 text-xs">
            <div className="flex justify-between">
              <span>Total cost:</span>
              <strong className="tabular-nums">₹{result.total_cost.toLocaleString('en-IN')}</strong>
            </div>
            <div className="flex justify-between">
              <span>Remaining budget:</span>
              <strong className="tabular-nums">₹{result.remaining_budget.toLocaleString('en-IN')}</strong>
            </div>
            <div className="w-full bg-slate-200 h-2.5 rounded-full overflow-hidden">
              <div className="bg-teal-700 h-full" style={{ width: `${pctUsed}%` }} />
            </div>
            {result.module_breakdown && (
              <div className="pt-2 space-y-1">
                <div className="font-semibold text-slate-700">Module Breakdown</div>
                {Object.entries(result.module_breakdown).map(([mod, info]) => (
                  <div key={mod} className="flex justify-between text-slate-600">
                    <span className="capitalize">{mod} ({info.count})</span>
                    <span className="tabular-nums">₹{info.cost_inr.toLocaleString('en-IN')}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="lg:col-span-8 space-y-4">
          {result.message && (
            <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-sm text-amber-900">
              {result.message}
            </div>
          )}

          <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
            <h2 className="text-base font-bold text-slate-900">
              Selected Interventions ({result.selected.length})
            </h2>
            <div className="divide-y divide-slate-100">
              {result.selected.map((it) => (
                <div key={it.id} className="py-3 space-y-1">
                  <div className="flex flex-wrap justify-between gap-2">
                    <span className="font-semibold text-sm text-slate-900">{it.name}</span>
                    <span className="text-sm font-bold text-teal-800 tabular-nums">₹{it.cost_inr.toLocaleString('en-IN')}</span>
                  </div>
                  <div className="text-xs text-slate-600">
                    {it.module} · Score: <strong>{it.score}</strong> · {it.reason}
                  </div>
                  {mode === 'technical' && (
                    <div className="text-xs text-slate-500">Basis: {it.basis}</div>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
            <h2 className="text-base font-bold text-slate-700">
              Not Selected ({result.not_selected.length})
            </h2>
            <div className="divide-y divide-slate-100">
              {result.not_selected.map((it) => (
                <div key={it.id} className="py-2.5 flex flex-wrap justify-between gap-2 text-xs text-slate-600">
                  <div>
                    <span className="font-medium text-slate-800">{it.name}</span> — {it.reason}
                  </div>
                  <span className="tabular-nums">₹{it.cost_inr.toLocaleString('en-IN')}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
