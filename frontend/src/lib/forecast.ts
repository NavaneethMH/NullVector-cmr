// Shapes and helpers for the real-satellite forecasts served by /api/forecasts

export interface ModelScore {
  name: string
  validation_mae: number
  test_mae: number | null
  test_rmse: number | null
  test_skill_vs_last_year?: number
  test_months_scored: number
}

export interface ForecastMap {
  outline?: GeoJSON.FeatureCollection
  point?: [number, number]
  site_km?: number
  ring_km?: [number, number]
}

export interface Forecast {
  site: string
  title: string
  place: string
  variable: string
  unit: string
  source: string
  licence: string
  generated_at: string
  latest_observation: string
  data_age_days: number
  stale: boolean
  history: { month: string; value: number; passes: number; local_excess?: number | null }[]
  forecast: { month: string; value: number; low: number; high: number }[]
  benchmark: { test_window: string; validation: string; chosen: string; models: ModelScore[] }
  limitations: string[]
  /** Set when the model failed its test and no forecast is shown */
  forecast_withheld?: string | null
  map?: ForecastMap
}

export const fmtMonth = (m: string) => {
  const [y, mo] = m.split('-').map(Number)
  return new Date(y, mo - 1, 1).toLocaleDateString('en-IN', { month: 'short', year: '2-digit' })
}

export const fmtDate = (d: string) =>
  new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })

export const digitsFor = (unit: string) => (unit === 'ppb' ? 1 : 3)

export function scores(data: Forecast) {
  const chosen = data.benchmark.models.find((m) => m.name === data.benchmark.chosen)!
  const baseline = data.benchmark.models.find((m) => m.name.startsWith('Same month last year'))!
  return { chosen, baseline }
}

/** Every month of the last `n` months (gaps as null), then the forecast, joined at the last month. */
export function chartRows(data: Forecast, n: number) {
  const known = new Map(data.history.map((h) => [h.month, h.value]))
  const lastMonth = data.history[data.history.length - 1].month
  const [ly, lm] = lastMonth.split('-').map(Number)
  const hist: { month: string; observed: number | null }[] = []
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(ly, lm - 1 - i, 1)
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
    hist.push({ month: key, observed: known.get(key) ?? null })
  }
  const last = hist[hist.length - 1]
  const fc = data.forecast.map((f) => ({ month: f.month, forecast: f.value, band: [f.low, f.high] as [number, number] }))
  if (last && last.observed != null) fc.unshift({ month: last.month, forecast: last.observed, band: [last.observed, last.observed] })
  const byMonth = new Map<string, Record<string, unknown>>()
  for (const r of [...hist, ...fc]) byMonth.set(r.month, { ...(byMonth.get(r.month) || {}), ...r })
  return [...byMonth.values()].sort((a, b) => String(a.month).localeCompare(String(b.month)))
}
