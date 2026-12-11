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

interface SavedScenario {
  id: string
  name: string
  budget: number
  total_cost: number
  utilisation_pct: number
  selected_count: number
  total_score: number
}

export function Optimise() {
  const { mode } = useMode()
  const [budget, setBudget] = useState<number>(2500000)
  const [weights, setWeights] = useState({ urgency: 3, impact: 3, confidence: 2, feasibility: 2 })
  const [result, setResult] = useState<AllocateResponse | null>(null)
  const [error, setError] = useState<string | null>(null)

  const [scenarios, setScenarios] = useState<SavedScenario[]>([])
  const [scenariosLoading, setScenariosLoading] = useState<boolean>(true)
  const [scenariosError, setScenariosError] = useState<string | null>(null)
  const [scenarioName, setScenarioName] = useState<string>('')
  const [saving, setSaving] = useState<boolean>(false)
  const [saveMsg, setSaveMsg] = useState<string | null>(null)
  const [inspected, setInspected] = useState<SavedScenario | null>(null)

  const loadScenarios = () => {
    setScenariosLoading(true)
    setScenariosError(null)
    apiFetch<{ scenarios: SavedScenario[] }>('/api/optimisation/scenarios')
      .then((res) => setScenarios(res.scenarios))
      .catch((e) => setScenariosError(e.message))
      .finally(() => setScenariosLoading(false))
  }

  useEffect(() => {
    loadScenarios()
  }, [])

  const handleSaveScenario = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!scenarioName.trim()) {
      setSaveMsg('Please enter a scenario name.')
      return
    }
    setSaving(true)
    setSaveMsg(null)
    try {
      const saved = await apiFetch<SavedScenario>('/api/optimisation/scenarios', {
        method: 'POST',
        body: JSON.stringify({ name: scenarioName.trim(), budget, weights }),
      })
      setScenarios((prev) => [...prev, saved])
      setScenarioName('')
      setSaveMsg(`Saved "${saved.name}".`)
    } catch (err) {
      setSaveMsg(err instanceof Error ? err.message : 'Failed to save scenario.')
    } finally {
      setSaving(false)
    }
  }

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

      {/* Saved Scenarios Section */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Saved Scenarios</h2>
            <p className="text-xs text-slate-600">Save the active budget and priority weights for comparison without altering the current run.</p>
          </div>
          <form onSubmit={handleSaveScenario} className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              placeholder="Scenario name (e.g. 25L Balanced)"
              value={scenarioName}
              onChange={(e) => setScenarioName(e.target.value)}
              className="border border-slate-300 rounded-lg px-3 py-1.5 text-xs"
            />
            <button
              type="submit"
              disabled={saving}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-teal-700 text-white hover:bg-teal-800 disabled:opacity-60"
            >
              {saving ? 'Saving...' : 'Save Scenario'}
            </button>
          </form>
        </div>
        {saveMsg && <p className="text-xs text-teal-800">{saveMsg}</p>}

        {scenariosLoading ? (
          <p className="text-xs text-slate-500">Loading saved scenarios...</p>
        ) : scenariosError ? (
          <p className="text-xs text-red-700">{scenariosError}</p>
        ) : scenarios.length === 0 ? (
          <p className="text-xs text-slate-500">No saved scenarios yet.</p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {scenarios.map((sc) => (
              <button
                key={sc.id}
                type="button"
                onClick={() => setInspected(sc)}
                className={`text-left p-3.5 rounded-lg border transition-colors ${
                  inspected?.id === sc.id ? 'border-teal-700 bg-teal-50/40' : 'border-slate-200 hover:border-teal-600'
                }`}
              >
                <div className="font-semibold text-sm text-slate-900">{sc.name}</div>
                <div className="text-xs text-slate-600 mt-1 tabular-nums">
                  Budget: ₹{sc.budget.toLocaleString('en-IN')} · Used: {sc.utilisation_pct}%
                </div>
                <div className="text-xs text-slate-500 tabular-nums">
                  {sc.selected_count} selected · Score: {sc.total_score}
                </div>
              </button>
            ))}
          </div>
        )}

        {inspected && (
          <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 text-xs space-y-1">
            <div className="flex justify-between">
              <span className="font-bold text-slate-900">Inspected Scenario: {inspected.name}</span>
              <button type="button" onClick={() => setInspected(null)} className="text-slate-500 hover:text-slate-800">Close</button>
            </div>
            <div className="text-slate-700 tabular-nums">
              Budget: ₹{inspected.budget.toLocaleString('en-IN')} · Allocated: ₹{inspected.total_cost.toLocaleString('en-IN')} ({inspected.utilisation_pct}%) · Selected: {inspected.selected_count} · Total Score: {inspected.total_score}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
