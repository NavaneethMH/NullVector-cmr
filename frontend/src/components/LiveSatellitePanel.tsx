import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Area, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { apiFetch } from '../api/client'
import { useMode } from '../context/ModeContext'
import { chartRows, digitsFor, fmtDate, fmtMonth, Forecast, scores } from '../lib/forecast'
import { AXIS_TICK, THEME, TOOLTIP_STYLE } from '../lib/theme'

// Real, current satellite data for a module page, next to its demo analysis.
// The page keeps its own map; this panel can ask it to show where the numbers come from.
export function LiveSatellitePanel({
  site,
  colour,
  mapLabel,
  shownOnMap,
  onToggleMap,
}: {
  site: string
  colour: string
  mapLabel?: string
  shownOnMap?: boolean
  onToggleMap?: (data: Forecast) => void
}) {
  const { mode } = useMode()
  const [data, setData] = useState<Forecast | null>(null)
  const [missing, setMissing] = useState(false)

  useEffect(() => {
    apiFetch<Forecast>(`/api/forecasts/${site}`)
      .then(setData)
      .catch(() => setMissing(true))
  }, [site])

  const rows = useMemo(() => (data ? chartRows(data, 24) : []), [data])

  if (missing) {
    return (
      <section className="space-y-1 border-t border-line pt-4 text-sm" aria-label="Live satellite data">
        <h2 className="font-bold">Live satellite data</h2>
        <p className="text-muted">The live series for this site is still being prepared.</p>
      </section>
    )
  }
  if (!data) return <p className="border-t border-line pt-4 text-sm text-muted">Loading live satellite data…</p>

  const { chosen, baseline } = scores(data)
  const digits = digitsFor(data.unit)
  const fmt = (v: number | null | undefined) => (v == null ? 'n/a' : v.toFixed(digits))
  const latest = data.history[data.history.length - 1]
  const next = data.forecast[0]
  const unit = data.unit === 'ppb' ? ' ppb' : ''
  // Where a series also has the site's own excess over the region (methane), show the latest one
  const excess = [...data.history].reverse().find((h) => h.local_excess != null)

  return (
    <section className="space-y-3 border-t border-line pt-4" aria-label="Live satellite data">
      <div>
        <div className="flex items-center gap-2">
          <span className="h-2 w-2 rounded-sm bg-water" aria-hidden />
          <h2 className="font-bold">Live satellite data</h2>
          <span className="text-xs text-muted">real, not demo</span>
        </div>
        <p className="mt-0.5 text-xs text-muted">{data.place}</p>
      </div>

      <p className={`text-xs ${data.stale ? 'text-danger' : 'text-muted'}`} role="status">
        {data.stale
          ? `Out of date: latest clear pass ${data.data_age_days} days ago (${fmtDate(data.latest_observation)}).`
          : `Latest clear pass ${fmtDate(data.latest_observation)} (${data.data_age_days} days ago).`}
      </p>

      <div className="h-28" aria-label={`${data.variable}: last 24 months and a 6-month forecast`} role="img">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={rows} margin={{ top: 4, right: 4, bottom: 0, left: 0 }}>
            <XAxis dataKey="month" tickFormatter={fmtMonth} tick={AXIS_TICK} tickLine={false} axisLine={{ stroke: THEME.line }} minTickGap={30} />
            <YAxis hide domain={['auto', 'auto']} />
            <Tooltip
              contentStyle={TOOLTIP_STYLE}
              labelFormatter={(m) => fmtMonth(String(m))}
              formatter={(v, n) =>
                Array.isArray(v)
                  ? [`${fmt(Number(v[0]))} to ${fmt(Number(v[1]))}`, 'Likely range']
                  : [`${fmt(Number(v))}${unit}`, n === 'observed' ? 'Measured' : 'Forecast']
              }
            />
            <Area dataKey="band" stroke="none" fill={THEME.ink} fillOpacity={0.12} isAnimationActive={false} />
            <Line dataKey="observed" stroke={colour} strokeWidth={2} dot={false} isAnimationActive={false} />
            <Line dataKey="forecast" stroke={THEME.ink} strokeWidth={1.5} strokeDasharray="4 3" dot={false} isAnimationActive={false} />
          </ComposedChart>
        </ResponsiveContainer>
      </div>

      <dl className="grid grid-cols-2 gap-2 text-sm">
        <div>
          <dt className="text-xs text-muted">Measured, {fmtMonth(latest.month)}</dt>
          <dd className="readout text-xl font-bold">{fmt(latest.value)}<span className="text-xs font-normal text-muted">{unit}</span></dd>
        </div>
        {next && (
          <div>
            <dt className="text-xs text-muted">Forecast, {fmtMonth(next.month)}</dt>
            <dd className="readout text-xl font-bold">{fmt(next.value)}<span className="text-xs font-normal text-muted">{unit}</span></dd>
          </div>
        )}
      </dl>
      {next ? (
        <p className="text-xs text-muted">
          Likely {fmt(next.low)} to {fmt(next.high)}. Tested on the latest 12 months it never saw: off by ±{fmt(chosen.test_mae)} on
          average, against ±{fmt(baseline.test_mae)} for “same month last year”.
        </p>
      ) : (
        <p className="text-xs text-muted">{data.forecast_withheld}</p>
      )}
      {excess && (
        <p className="text-xs text-muted">
          The landfill itself, latest clear reading ({fmtMonth(excess.month)}):{' '}
          <span className="font-semibold text-ink">
            {(excess.local_excess as number) >= 0 ? '+' : ''}{(excess.local_excess as number).toFixed(1)} ppb
          </span>{' '}
          against the region. Measured only: clouds leave too few readings to forecast it.
        </p>
      )}
      {mode === 'technical' && (
        <p className="text-xs text-muted">
          {data.variable}. Model: {chosen.name} (chosen on validation error). Source: {data.source}.
        </p>
      )}

      <div className="flex flex-wrap items-center gap-3">
        {onToggleMap && (
          <button type="button" className="btn-secondary text-sm" aria-pressed={!!shownOnMap} onClick={() => onToggleMap(data)}>
            {shownOnMap ? 'Back to the demo site' : mapLabel ?? 'Show on map'}
          </button>
        )}
        <Link to="/trends" className="link text-sm">Full trend and benchmark</Link>
      </div>
    </section>
  )
}
