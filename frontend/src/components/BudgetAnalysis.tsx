import { useEffect, useMemo, useState } from 'react'
import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from 'recharts'
import { apiFetch } from '../api/client'
import { MODULES, ModuleKey, moduleName } from '../lib/modules'
import { Intervention } from '../types'
import { CountUp } from './motion/CountUp'
import { AXIS_TICK, THEME, TOOLTIP_STYLE } from '../lib/theme'

interface SweepPoint {
  budget: number
  total_cost: number
  total_score: number
  selected_count: number
  by_module: Partial<Record<ModuleKey, number>>
}

interface SweepResponse {
  full_cost: number
  max_score: number | null
  points: SweepPoint[]
}

interface Allocation {
  budget: number
  total_cost: number
  remaining_budget: number
  total_score: number
  selected: Intervention[]
  not_selected: Intervention[]
}

interface Props {
  allocation: Allocation
  weights: Record<string, number>
  onPickBudget: (b: number) => void
}

const MODULE_KEYS: ModuleKey[] = ['aquatrace', 'methanemap', 'mineregen']
const AXIS = AXIS_TICK
const TOOLTIP = TOOLTIP_STYLE

// ₹ in the Indian way: lakh (1,00,000) and crore (1,00,00,000)
export function inr(n: number): string {
  if (n >= 1e7) return `₹${(n / 1e7).toFixed(2)} Cr`
  if (n >= 1e5) return `₹${(n / 1e5).toFixed(1)} L`
  return `₹${Math.round(n).toLocaleString('en-IN')}`
}
// Short form for chart axes, where space is tight
const inrAxis = (n: number) => (n >= 1e7 ? `₹${+(n / 1e7).toFixed(1)}Cr` : n >= 1e5 ? `₹${Math.round(n / 1e5)}L` : n === 0 ? '₹0' : `₹${Math.round(n / 1e3)}k`)

export function BudgetAnalysis({ allocation, weights, onPickBudget }: Props) {
  const [sweep, setSweep] = useState<SweepResponse | null>(null)
  const [sweepError, setSweepError] = useState<string | null>(null)

  // The curve depends only on the weights, not on the budget you have typed
  const weightKey = JSON.stringify(weights)
  useEffect(() => {
    let cancelled = false
    const t = window.setTimeout(() => {
      apiFetch<SweepResponse>('/api/optimisation/sweep', { method: 'POST', body: JSON.stringify({ weights, steps: 30 }) })
        .then((r) => {
          if (!cancelled) {
            setSweep(r)
            setSweepError(null)
          }
        })
        .catch((e: Error) => !cancelled && setSweepError(e.message))
    }, 300)
    return () => {
      cancelled = true
      window.clearTimeout(t)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [weightKey])

  const all = useMemo(() => [...allocation.selected, ...allocation.not_selected], [allocation])
  const funded = new Set(allocation.selected.map((i) => i.id))
  const utilisation = allocation.budget > 0 ? (allocation.total_cost / allocation.budget) * 100 : 0
  const scorePerLakh = allocation.total_cost > 0 ? allocation.total_score / (allocation.total_cost / 1e5) : 0

  // Plain-language findings from the sweep
  const insight = useMemo(() => {
    if (!sweep) return null
    const pts = sweep.points
    const top = pts[pts.length - 1].total_score
    const saturation = pts.find((p) => p.total_score >= top - 1e-9)
    // Prefer the next budget that funds at least one more fix; a tiny score gain alone is not worth a tip
    const better = pts.filter((p) => p.budget > allocation.budget && p.total_score > allocation.total_score + 1e-9)
    const next = better.find((p) => p.selected_count > allocation.selected.length) ?? better[0]
    return { saturation, next, top }
  }, [sweep, allocation.budget, allocation.total_score, allocation.selected.length])

  const scatter = all.map((it) => ({
    id: it.id,
    name: it.name,
    module: it.module as ModuleKey,
    cost: it.cost_inr / 1e5,
    score: it.score ?? 0,
    funded: funded.has(it.id),
  }))

  return (
    <section className="space-y-5" aria-labelledby="budget-analysis">
      <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-ink pb-2">
        <h2 id="budget-analysis" className="text-xl font-bold">Budget analysis</h2>
        <span className="text-xs text-muted">Scores and costs are team estimates. See each fix for its basis.</span>
      </div>

      {/* Headline numbers */}
      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { label: 'Allocated', value: <CountUp value={allocation.total_cost} format={inr} />, sub: `of ${inr(allocation.budget)}` },
          { label: 'Budget used', value: <CountUp value={utilisation} format={(n) => `${n.toFixed(1)}%`} />, sub: `${inr(allocation.remaining_budget)} left over` },
          { label: 'Fixes funded', value: <CountUp value={allocation.selected.length} />, sub: `of ${all.length} proposed` },
          { label: 'Score per ₹1 lakh', value: <CountUp value={scorePerLakh} format={(n) => n.toFixed(3)} />, sub: `total score ${allocation.total_score}` },
        ].map((k) => (
          <div key={k.label} className="panel p-4">
            <dt className="text-xs font-medium text-muted">{k.label}</dt>
            <dd className="mt-1 font-display text-2xl font-bold" style={{ fontStretch: '82%' }}>{k.value}</dd>
            <dd className="text-xs text-muted tabular-nums">{k.sub}</dd>
          </div>
        ))}
      </dl>

      {sweepError && <p className="note">The budget curve could not be loaded. {sweepError}</p>}

      {sweep && insight && (
        <>
          <div className="grid gap-4 lg:grid-cols-2">
            <figure className="panel p-4">
              <figcaption className="mb-1 text-sm font-semibold">What more money buys</figcaption>
              <p className="mb-3 text-xs text-muted">Best total score at each budget. Click the chart to try that budget.</p>
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart
                    data={sweep.points}
                    onClick={(s) => {
                      const i = Number(s?.activeTooltipIndex)
                      if (Number.isFinite(i) && sweep.points[i]) onPickBudget(sweep.points[i].budget)
                    }}
                    style={{ cursor: 'pointer' }}
                  >
                    <defs>
                      <linearGradient id="scoreFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor={THEME.ink} stopOpacity={0.35} />
                        <stop offset="100%" stopColor={THEME.ink} stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid stroke={THEME.grid} vertical={false} />
                    <XAxis dataKey="budget" type="number" domain={[0, 'dataMax']} tickFormatter={inrAxis} tick={AXIS} tickLine={false} axisLine={{ stroke: THEME.line }} minTickGap={28} />
                    <YAxis tick={AXIS} tickLine={false} axisLine={false} width={36} />
                    <Tooltip
                      contentStyle={TOOLTIP}
                      labelFormatter={(b) => `Budget ${inr(Number(b))}`}
                      formatter={(v, _n, item) => [`${v} (${(item.payload as SweepPoint).selected_count} fixes)`, 'Total score']}
                    />
                    <Area type="stepAfter" dataKey="total_score" stroke={THEME.ink} strokeWidth={2} fill="url(#scoreFill)" animationDuration={700} />
                    <ReferenceLine x={Math.min(allocation.budget, sweep.full_cost)} stroke={THEME.ink} strokeDasharray="4 3" label={{ value: 'Your budget', position: 'insideTopRight', fontSize: 11, fill: THEME.ink }} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </figure>

            <figure className="panel p-4">
              <figcaption className="mb-1 text-sm font-semibold">Where the money goes as the budget grows</figcaption>
              <p className="mb-3 text-xs text-muted">Spending per module in the best plan at each budget.</p>
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={sweep.points.map((p) => ({ budget: p.budget, ...Object.fromEntries(MODULE_KEYS.map((k) => [k, p.by_module[k] ?? 0])) }))}>
                    <CartesianGrid stroke={THEME.grid} vertical={false} />
                    <XAxis dataKey="budget" type="number" domain={[0, 'dataMax']} tickFormatter={inrAxis} tick={AXIS} tickLine={false} axisLine={{ stroke: THEME.line }} minTickGap={28} />
                    <YAxis tickFormatter={inrAxis} tick={AXIS} tickLine={false} axisLine={false} width={44} />
                    <Tooltip contentStyle={TOOLTIP} labelFormatter={(b) => `Budget ${inr(Number(b))}`} formatter={(v, n) => [inr(Number(v)), moduleName(String(n))]} />
                    {MODULE_KEYS.map((k) => (
                      <Area key={k} type="stepAfter" dataKey={k} stackId="m" stroke={MODULES[k].color} fill={MODULES[k].color} fillOpacity={0.55} animationDuration={700} />
                    ))}
                    <ReferenceLine x={Math.min(allocation.budget, sweep.full_cost)} stroke={THEME.ink} strokeDasharray="4 3" />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
              <div className="mt-2 flex flex-wrap gap-4 text-xs text-muted">
                {MODULE_KEYS.map((k) => (
                  <span key={k} className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-sm" style={{ background: MODULES[k].color }} aria-hidden />
                    {MODULES[k].name}
                  </span>
                ))}
              </div>
            </figure>
          </div>

          <ul className="grid gap-2 text-sm sm:grid-cols-2">
            <li className="note">
              {insight.next ? (
                <>
                  Raising the budget to <strong className="text-ink">{inr(insight.next.budget)}</strong> funds{' '}
                  {insight.next.selected_count} fixes instead of {allocation.selected.length} and lifts the total score from{' '}
                  {allocation.total_score} to {insight.next.total_score}.{' '}
                  <button type="button" className="link" onClick={() => onPickBudget(insight.next!.budget)}>Try it</button>
                </>
              ) : (
                <>This budget already reaches the highest score possible with these priorities.</>
              )}
            </li>
            <li className="note">
              {insight.saturation && (
                <>
                  Above <strong className="text-ink">{inr(insight.saturation.budget)}</strong> extra money buys nothing more: every useful fix is
                  already funded. (Budget levels are sampled, so the true point may be a little lower.)
                </>
              )}
            </li>
          </ul>
        </>
      )}

      <figure className="panel p-4">
        <figcaption className="mb-1 text-sm font-semibold">Value for money of each fix</figcaption>
        <p className="mb-3 text-xs text-muted">Higher and further left is better value. Solid dots are funded at your budget.</p>
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <ScatterChart margin={{ top: 8, right: 12, bottom: 4, left: 0 }}>
              <CartesianGrid stroke={THEME.grid} />
              <XAxis dataKey="cost" type="number" name="Cost" unit=" L" tick={AXIS} tickLine={false} axisLine={{ stroke: THEME.line }} />
              <YAxis dataKey="score" type="number" name="Score" tick={AXIS} tickLine={false} axisLine={false} width={36} />
              <ZAxis range={[90, 90]} />
              <Tooltip
                contentStyle={TOOLTIP}
                cursor={{ strokeDasharray: '3 3' }}
                content={({ payload }) => {
                  const d = payload?.[0]?.payload as (typeof scatter)[number] | undefined
                  if (!d) return null
                  return (
                    <div className="rounded border border-line bg-surface px-2.5 py-1.5 text-xs shadow-sm">
                      <div className="font-semibold">{d.name}</div>
                      <div className="text-muted">
                        {moduleName(d.module)} · {inr(d.cost * 1e5)} · score {d.score} · {d.funded ? 'funded' : 'not funded'}
                      </div>
                    </div>
                  )
                }}
              />
              <Scatter data={scatter} animationDuration={600}>
                {scatter.map((d) => (
                  <Cell
                    key={d.id}
                    fill={d.funded ? MODULES[d.module]?.color ?? THEME.muted : THEME.paper}
                    stroke={MODULES[d.module]?.color ?? THEME.muted}
                    strokeWidth={2}
                  />
                ))}
              </Scatter>
            </ScatterChart>
          </ResponsiveContainer>
        </div>
      </figure>
    </section>
  )
}
