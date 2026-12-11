import { useEffect, useState } from 'react'
import { apiFetch } from '../api/client'
import { EvidenceBadge } from '../components/EvidenceBadge'
import { ErrorState, LoadingState } from '../components/States'
import { useMode } from '../context/ModeContext'
import { useAuth } from '../context/AuthContext'
import { isSupabaseConfigured } from '../lib/supabase'
import { Link } from 'react-router-dom'
import { Evidence, Intervention } from '../types'
import { MODULES, moduleName } from '../lib/modules'
import { BudgetAnalysis, inr } from '../components/BudgetAnalysis'
import { CountUp } from '../components/motion/CountUp'

const PRESETS = [1000000, 2500000, 5000000]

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

  // A public copy with no sign-in turns saving off: every visitor would share one list
  const [readOnly, setReadOnly] = useState(false)
  // With real accounts set up, saving needs one: demo visitors are asked to sign in
  const { isDemoMode } = useAuth()
  const needsSignIn = isSupabaseConfigured && isDemoMode

  const loadScenarios = () => {
    setScenariosLoading(true)
    setScenariosError(null)
    apiFetch<{ scenarios: SavedScenario[]; read_only?: boolean }>('/api/optimisation/scenarios')
      .then((res) => {
        setScenarios(res.scenarios)
        setReadOnly(!!res.read_only)
      })
      .catch((e) => setScenariosError(e.message))
      .finally(() => setScenariosLoading(false))
  }

  useEffect(() => {
    loadScenarios()
  }, [])

  const handleSaveScenario = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!scenarioName.trim()) {
      setSaveMsg('Give the scenario a name to save it.')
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
      setSaveMsg(err instanceof Error ? err.message : 'The scenario could not be saved. Try again.')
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
    <div className="max-w-7xl mx-auto px-4 py-8 sm:px-6 space-y-8">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold">Choose which fixes to fund</h1>
          <p className="mt-1 max-w-2xl text-muted">
            {mode === 'public'
              ? 'Set a budget and say what matters most. The list updates to show the fixes that do the most within it.'
              : 'Weighted-sum MCDA scoring, then 0/1 knapsack selection across all three modules.'}
          </p>
        </div>
        <EvidenceBadge evidence={result.evidence} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-4 panel p-5 space-y-5 lg:sticky lg:top-20 lg:self-start">
          <div>
            <label htmlFor="budget" className="label">
              Budget (₹)
            </label>
            <input
              id="budget"
              type="number"
              min={0}
              step={50000}
              value={budget}
              onChange={(e) => setBudget(Math.max(0, Number(e.target.value)))}
              className="w-full field tabular-nums"
            />
            <div className="mt-2 flex flex-wrap gap-1.5" role="group" aria-label="Quick budgets">
              {PRESETS.map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setBudget(p)}
                  aria-pressed={budget === p}
                  className={`btn rounded-full px-3 py-1 text-xs ${budget === p ? 'bg-ink text-paper' : 'border border-line bg-surface text-muted hover:border-ink/40 hover:text-ink'}`}
                >
                  {inr(p)}
                </button>
              ))}
            </div>
          </div>

          <div className="pt-4 border-t border-line">
          <fieldset className="space-y-3">
            <legend className="mb-1 text-sm font-semibold text-ink">How much each factor counts</legend>
            {(['urgency', 'impact', 'confidence', 'feasibility'] as const).map((k) => (
              <div key={k} className="space-y-1">
                <div className="flex justify-between text-sm">
                  <label htmlFor={`w-${k}`} className="capitalize font-medium text-ink">{k}</label>
                  <span className="tabular-nums text-muted">
                    {weights[k]} ({Math.round((result.normalised_weights[k] || 0) * 100)}%)
                  </span>
                </div>
                <input
                  id={`w-${k}`}
                  type="range"
                  min={0}
                  max={5}
                  step={1}
                  value={weights[k]}
                  onChange={(e) => setWeights({ ...weights, [k]: Number(e.target.value) })}
                  className="w-full accent-ink"
                />
              </div>
            ))}
          </fieldset>
          </div>

          <div className="pt-4 border-t border-line space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-muted">Allocated</span>
              <strong>₹<CountUp value={result.total_cost} /></strong>
            </div>
            <div className="flex justify-between">
              <span className="text-muted">Left over</span>
              <strong>₹<CountUp value={result.remaining_budget} /></strong>
            </div>
            <div className="w-full bg-line h-2 rounded-sm overflow-hidden">
              <div className="bg-accent h-full transition-[width] duration-500 ease-out" style={{ width: `${pctUsed}%` }} />
            </div>
            {result.module_breakdown && (
              <div className="pt-2 space-y-1">
                <div className="font-semibold text-ink">By module</div>
                {Object.entries(result.module_breakdown).map(([mod, info]) => (
                  <div key={mod} className="flex justify-between text-muted">
                    <span>{moduleName(mod)} ({info.count})</span>
                    <span className="tabular-nums">₹{info.cost_inr.toLocaleString('en-IN')}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="lg:col-span-8 space-y-4">
          {result.message && (
            <div className="px-4 py-3 rounded-sm border-l-4 border-methane bg-warn/10 text-sm text-warn">
              {result.message}
            </div>
          )}

          <section>
            <h2 className="text-xl font-bold border-b border-ink pb-2">
              Funded ({result.selected.length})
            </h2>
            <div className="divide-y divide-line">
              {result.selected.map((it) => (
                <div key={it.id} className="py-3 space-y-1">
                  <div className="flex flex-wrap justify-between gap-2">
                    <span className="font-semibold text-sm text-ink">{it.name}</span>
                    <span className="text-sm font-semibold tabular-nums">₹{it.cost_inr.toLocaleString('en-IN')}</span>
                  </div>
                  <div className="text-xs text-muted">
                    <span className={MODULES[it.module as keyof typeof MODULES]?.text}>{moduleName(it.module)}</span>, score {it.score}. {it.reason}
                  </div>
                  {mode === 'technical' && (
                    <div className="text-xs text-muted">Basis: {it.basis}</div>
                  )}
                </div>
              ))}
            </div>
          </section>

          <section>
            <h2 className="text-xl font-bold border-b border-ink pb-2">
              Not funded ({result.not_selected.length})
            </h2>
            <div className="divide-y divide-line">
              {result.not_selected.map((it) => (
                <div key={it.id} className="py-2.5 flex flex-wrap justify-between gap-2 text-sm text-muted">
                  <div>
                    <span className="font-medium text-ink">{it.name}</span>. {it.reason}
                  </div>
                  <span className="tabular-nums">₹{it.cost_inr.toLocaleString('en-IN')}</span>
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>

      <BudgetAnalysis allocation={result} weights={weights} onPickBudget={setBudget} />

      {/* Saved scenarios */}
      <section className="space-y-4 border-t border-line pt-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold">Saved scenarios</h2>
            <p className="text-sm text-muted">
              {needsSignIn
                ? 'Sign in to save this budget and these priorities and compare them later.'
                : readOnly
                ? 'Saving is turned off on this public copy: it has no sign-in, so every visitor would share one list. Run TerraSentinel yourself to save scenarios.'
                : 'Save this budget and these priorities so you can compare them with others later.'}
            </p>
          </div>
          {needsSignIn && <Link to="/login" className="btn-primary">Sign in to save</Link>}
          {!readOnly && !needsSignIn && <form onSubmit={handleSaveScenario} className="flex flex-wrap items-center gap-2">
            <label htmlFor="scenario-name" className="sr-only">Scenario name</label>
            <input
              id="scenario-name"
              type="text"
              placeholder="Name, e.g. 25 lakh balanced"
              value={scenarioName}
              onChange={(e) => setScenarioName(e.target.value)}
              className="field sm:w-64"
            />
            <button
              type="submit"
              disabled={saving}
              className="btn-primary"
            >
              {saving ? 'Saving…' : 'Save scenario'}
            </button>
          </form>}
        </div>
        {saveMsg && <p className="text-sm text-muted" role="status">{saveMsg}</p>}

        {readOnly || needsSignIn ? null : scenariosLoading ? (
          <p className="text-sm text-muted">Loading saved scenarios…</p>
        ) : scenariosError ? (
          <p className="text-sm text-danger">Saved scenarios could not be loaded. {scenariosError}</p>
        ) : scenarios.length === 0 ? (
          <p className="text-sm text-muted">Nothing saved yet. Name the current setup above and save it to compare later.</p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {scenarios.map((sc) => (
              <button
                key={sc.id}
                type="button"
                onClick={() => setInspected(sc)}
                aria-pressed={inspected?.id === sc.id}
                className={`text-left p-3.5 rounded-md border bg-surface ${
                  inspected?.id === sc.id ? 'border-accent ring-1 ring-accent' : 'border-line hover:border-ink/40'
                }`}
              >
                <div className="font-semibold text-sm text-ink">{sc.name}</div>
                <div className="text-xs text-muted mt-1 tabular-nums">
                  ₹{sc.budget.toLocaleString('en-IN')} budget, {sc.utilisation_pct}% used
                </div>
                <div className="text-xs text-muted tabular-nums">
                  {sc.selected_count} fixes, total score {sc.total_score}
                </div>
              </button>
            ))}
          </div>
        )}

        {inspected && (
          <div className="note space-y-1">
            <div className="flex justify-between">
              <span className="font-semibold text-ink">{inspected.name}</span>
              <button type="button" onClick={() => setInspected(null)} className="text-muted hover:text-ink">Close</button>
            </div>
            <div className="text-muted tabular-nums">
              ₹{inspected.total_cost.toLocaleString('en-IN')} of ₹{inspected.budget.toLocaleString('en-IN')} allocated ({inspected.utilisation_pct}%). {inspected.selected_count} fixes funded, total score {inspected.total_score}.
            </div>
          </div>
        )}
      </section>
    </div>
  )
}
