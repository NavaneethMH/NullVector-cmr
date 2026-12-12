import { useEffect, useMemo, useState } from 'react'
import { Area, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { apiFetch } from '../api/client'
import { ErrorState, LoadingState } from '../components/States'
import { useMode } from '../context/ModeContext'
import { chartRows, fmtDate, fmtMonth, Forecast } from '../lib/forecast'
import { AXIS_TICK, THEME, TOOLTIP_STYLE } from '../lib/theme'

// Colour by what is measured; anything new falls back to the plain ink colour
const COLOURS: Record<string, string> = { 'mine-real': THEME.land, 'landfill-real': THEME.methane }

export function Trends() {
  // Show only the forecasts the server has, so a series still being prepared is not an error
  const [sites, setSites] = useState<string[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    apiFetch<{ forecasts: { site: string }[] }>('/api/forecasts')
      .then((r) => setSites(r.forecasts.map((f) => f.site)))
      .catch((e: Error) => setError(e.message))
  }, [])

  return (
    <div className="mx-auto max-w-6xl space-y-10 px-4 py-8 sm:px-6">
      <header className="max-w-3xl">
        <h1 className="text-3xl font-bold">Satellite trends and forecasts</h1>
        <p className="mt-2 text-muted">
          Real measurements from Sentinel satellites, updated from the latest passes, and a forecast of the next six
          months. Each forecast was tested on the most recent year, which the model never saw while it was built.
        </p>
      </header>
      {error && <ErrorState message={`The forecasts could not be loaded. ${error}`} />}
      {!sites && !error && <LoadingState />}
      {sites?.map((id) => (
        <ForecastSection key={id} site={id} colour={COLOURS[id] ?? THEME.ink} />
      ))}
      <section className="panel p-5 text-sm text-muted">
        <h2 className="text-lg font-bold text-ink">Why groundwater has no forecast</h2>
        <p className="mt-1">
          No free source publishes repeated, up-to-date well measurements for Bengaluru. The AquaTrace wells are
          demo data from a single date, and a forecast from them would be invented. It needs real lab or CGWB results
          measured several times a year.
        </p>
      </section>
    </div>
  )
}

function ForecastSection({ site, colour }: { site: string; colour: string }) {
  const { mode } = useMode()
  const [data, setData] = useState<Forecast | null>(null)
  const [error, setError] = useState<string | null>(null)
  // Which part of the timeline to show: everything, or only the past, the present or the future
  const [view, setView] = useState<'all' | 'past' | 'present' | 'future'>('all')

  useEffect(() => {
    apiFetch<Forecast>(`/api/forecasts/${site}`).then(setData).catch((e: Error) => setError(e.message))
  }, [site])

  // Last three years of history (gaps kept), then the forecast, on one time axis
  const allRows = useMemo(() => (data ? chartRows(data, 36) : []), [data])
  const rows = useMemo(() => {
    if (view === 'past') return allRows.filter((r) => r.observed !== undefined).map(({ month, observed }) => ({ month, observed }))
    if (view === 'future') {
      // The forecast months, joined to the last measured month
      const firstFuture = allRows.findIndex((r) => r.forecast !== undefined)
      return firstFuture < 0 ? [] : allRows.slice(firstFuture)
    }
    return allRows
  }, [allRows, view])

  if (error) return <ErrorState message={`This forecast could not be loaded. ${error}`} />
  if (!data) return <LoadingState />

  const chosen = data.benchmark.models.find((m) => m.name === data.benchmark.chosen)!
  const baseline = data.benchmark.models.find((m) => m.name.startsWith('Same month last year'))!
  const best = [...data.benchmark.models].filter((m) => m.test_mae != null).sort((a, b) => a.test_mae! - b.test_mae!)[0]
  const digits = data.unit === 'ppb' ? 1 : 3
  const fmt = (v: number | null | undefined) => (v == null ? 'n/a' : v.toFixed(digits))
  const next = data.forecast[0]
  // Measured landfill excess (landfill pixels minus the regional level), where it exists
  const excess = data.history.filter((h) => h.local_excess != null).slice(-12)
  const excessAvg = excess.length ? excess.reduce((a, h) => a + (h.local_excess as number), 0) / excess.length : null

  return (
    <section className="space-y-4" aria-labelledby={`h-${site}`}>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="max-w-3xl">
          <h2 id={`h-${site}`} className="text-2xl font-bold">{data.title}</h2>
          <p className="text-sm text-muted">{data.place}</p>
        </div>
        <p className={`text-sm ${data.stale ? 'text-danger' : 'text-muted'}`} role="status">
          {data.stale
            ? `Out of date: the latest clear pass is ${data.data_age_days} days old (${fmtDate(data.latest_observation)}).`
            : `Latest clear satellite pass: ${fmtDate(data.latest_observation)} (${data.data_age_days} days ago).`}
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div className="inline-flex rounded-md border border-line bg-surface p-0.5" role="group" aria-label="Time to show">
          {(['all', 'past', 'present', 'future'] as const).map((v) => (
            <button
              key={v}
              type="button"
              aria-pressed={view === v}
              onClick={() => setView(v)}
              className={`rounded px-3 py-1 text-sm font-semibold capitalize ${view === v ? 'bg-ink text-paper' : 'text-muted hover:text-ink'}`}
            >
              {v === 'all' ? 'All' : v[0].toUpperCase() + v.slice(1)}
            </button>
          ))}
        </div>
        <p className="text-sm text-muted">
          {view === 'past' && 'Measured history: the last three years of satellite passes.'}
          {view === 'present' && 'The latest measured month.'}
          {view === 'future' && (next ? 'Forecast for the next 6 months, with its likely range.' : 'No forecast is shown for this series.')}
          {view === 'all' && 'Measured history and the forecast together.'}
        </p>
      </div>

      {view === 'present' ? (
        <PresentPanel data={data} fmt={fmt} />
      ) : view === 'future' && !next ? (
        <div className="panel p-4 text-sm text-muted">{data.forecast_withheld}</div>
      ) : (
      <div className="panel p-4">
        <div className="mb-2 flex flex-wrap items-baseline gap-x-6 gap-y-1 text-sm">
          <span className="flex items-center gap-2"><span className="h-0.5 w-5" style={{ background: colour }} aria-hidden />Measured ({data.variable})</span>
          {next && view !== 'past' && (
            <>
              <span className="flex items-center gap-2"><span className="h-0.5 w-5 border-t-2 border-dashed" style={{ borderColor: THEME.ink }} aria-hidden />Forecast</span>
              <span className="flex items-center gap-2"><span className="h-3 w-5 rounded-sm bg-ink/15" aria-hidden />Likely range (8 in 10 past errors fell inside)</span>
            </>
          )}
        </div>
        <div className="h-72">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={rows} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
              <CartesianGrid stroke={THEME.grid} vertical={false} />
              <XAxis dataKey="month" tickFormatter={fmtMonth} tick={AXIS_TICK} tickLine={false} axisLine={{ stroke: THEME.line }} minTickGap={24} />
              <YAxis tick={AXIS_TICK} tickLine={false} axisLine={false} width={52} domain={['auto', 'auto']} tickFormatter={(v) => Number(v).toFixed(data.unit === 'ppb' ? 0 : 2)} />
              <Tooltip
                contentStyle={TOOLTIP_STYLE}
                labelFormatter={(m) => fmtMonth(String(m))}
                formatter={(v, n) => {
                  if (Array.isArray(v)) return [`${fmt(Number(v[0]))} to ${fmt(Number(v[1]))}`, 'Likely range']
                  return [`${fmt(Number(v))} ${data.unit === 'ppb' ? 'ppb' : ''}`, n === 'observed' ? 'Measured' : 'Forecast']
                }}
              />
              <Area dataKey="band" stroke="none" fill={THEME.ink} fillOpacity={0.12} isAnimationActive={false} />
              <Line dataKey="observed" stroke={colour} strokeWidth={2} dot={{ r: 2 }} connectNulls={false} isAnimationActive={false} />
              <Line dataKey="forecast" stroke={THEME.ink} strokeWidth={2} strokeDasharray="5 4" dot={false} isAnimationActive={false} />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
        <p className="mt-2 text-xs text-muted">Gaps are months with no clear satellite pass (mostly monsoon cloud).</p>
      </div>
      )}

      {excessAvg != null && (
        <div className="panel p-4 text-sm">
          <h3 className="font-bold">The landfill itself (measured, not forecast)</h3>
          <p className="mt-1 text-muted">
            In the last {excess.length} months with a clear reading over the landfill, its pixels averaged{' '}
            <span className="font-semibold text-ink">{excessAvg >= 0 ? '+' : ''}{excessAvg.toFixed(1)} ppb</span> compared with
            the surrounding region. Clouds leave a reading in only some months, too few to forecast.
          </p>
          <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted tabular-nums">
            {excess.map((h) => (
              <li key={h.month}>{fmtMonth(h.month)}: {(h.local_excess as number) >= 0 ? '+' : ''}{(h.local_excess as number).toFixed(1)}</li>
            ))}
          </ul>
        </div>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        <div className="panel p-4 text-sm">
          <h3 className="font-bold">How good is this forecast?</h3>
          {next ? (
            <>
              <p className="mt-1 text-muted">
                On the latest 12 months ({data.benchmark.test_window.split(' to ').map(fmtMonth).join(' to ')}), which it never saw, it was off by about{' '}
                <span className="font-semibold text-ink">±{fmt(chosen.test_mae)}</span> on average. Simply repeating the same
                month last year was off by ±{fmt(baseline.test_mae)}.
              </p>
              {best && best.name !== chosen.name && (
                <p className="mt-2 text-muted">
                  On that test year, “{best.name.replace(' (baseline)', '')}” did better (±{fmt(best.test_mae)}). The forecast
                  keeps the model chosen before the test, so the test stays a fair check.
                </p>
              )}
              <p className="mt-2 text-muted">
                Next month ({fmtMonth(next.month)}): <span className="font-semibold text-ink">{fmt(next.value)}</span>, likely
                between {fmt(next.low)} and {fmt(next.high)}.
              </p>
            </>
          ) : (
            <p className="mt-1 text-muted">{data.forecast_withheld} The measured series is shown on its own.</p>
          )}
        </div>
        <div className="panel p-4 text-sm">
          <h3 className="font-bold">What this cannot tell you</h3>
          <ul className="mt-1 list-disc space-y-1 pl-5 text-muted">
            {data.limitations.map((l) => <li key={l}>{l}</li>)}
          </ul>
        </div>
      </div>

      {mode === 'technical' && (
        <div className="panel overflow-x-auto p-4 text-sm">
          <h3 className="font-bold">Benchmark</h3>
          <p className="mt-1 text-xs text-muted">
            Mean absolute error, in {data.unit}. Validation: {data.benchmark.validation}. Test: one fit on everything
            before {data.benchmark.test_window.split(' to ')[0]}, scored on every month of the window with a clear pass.
            Skill = 1 − (model test error ÷ “same month last year” test error).
          </p>
          <table className="mt-3 w-full text-left tabular-nums">
            <thead className="text-xs text-muted">
              <tr><th className="py-1 pr-4 font-semibold">Model</th><th className="pr-4 font-semibold">Validation</th><th className="pr-4 font-semibold">Test</th><th className="pr-4 font-semibold">Test RMSE</th><th className="font-semibold">Skill</th></tr>
            </thead>
            <tbody className="divide-y divide-line">
              {data.benchmark.models.map((m) => (
                <tr key={m.name} className={m.name === data.benchmark.chosen ? 'text-ink' : 'text-muted'}>
                  <td className="py-1.5 pr-4">{m.name}{m.name === data.benchmark.chosen && <span className="ml-2 text-xs font-semibold">chosen</span>}</td>
                  <td className="pr-4">{fmt(m.validation_mae)}</td>
                  <td className="pr-4">{fmt(m.test_mae)}</td>
                  <td className="pr-4">{fmt(m.test_rmse)}</td>
                  <td>{m.test_skill_vs_last_year == null ? 'n/a' : `${Math.round(m.test_skill_vs_last_year * 100)} %`}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-3 text-xs text-muted">Source: {data.source}. Licence: {data.licence}. Generated {fmtDate(data.generated_at)}.</p>
        </div>
      )}
    </section>
  )
}


/** The latest measured month for a series, in plain figures. */
function PresentPanel({ data, fmt }: { data: Forecast; fmt: (v: number | null | undefined) => string }) {
  const latest = data.history[data.history.length - 1]
  const yearAgo = data.history.find((h) => {
    const [y, m] = latest.month.split('-').map(Number)
    return h.month === `${y - 1}-${String(m).padStart(2, '0')}`
  })
  const unit = data.unit === 'ppb' ? ' ppb' : ''
  return (
    <div className="panel grid gap-4 p-4 text-sm sm:grid-cols-3">
      <div>
        <p className="text-muted">Latest measured month ({fmtMonth(latest.month)})</p>
        <p className="readout text-3xl font-bold">{fmt(latest.value)}<span className="text-sm font-normal text-muted">{unit}</span></p>
      </div>
      <div>
        <p className="text-muted">Clear satellite passes that month</p>
        <p className="readout text-3xl font-bold">{latest.passes}</p>
      </div>
      <div>
        <p className="text-muted">Same month a year earlier</p>
        <p className="readout text-3xl font-bold">
          {yearAgo ? fmt(yearAgo.value) : 'no clear pass'}
          {yearAgo && <span className="text-sm font-normal text-muted">{unit}</span>}
        </p>
      </div>
      <p className="text-xs text-muted sm:col-span-3">Latest clear pass: {fmtDate(data.latest_observation)}. {data.variable}.</p>
    </div>
  )
}
