import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { apiFetch } from '../api/client'
import { EvidenceBadge } from '../components/EvidenceBadge'
import { ErrorState, LoadingState } from '../components/States'
import { SyntheticBanner } from '../components/SyntheticBanner'
import { useMode } from '../context/ModeContext'
import { useRegion } from '../context/RegionContext'
import { useAuth } from '../context/AuthContext'
import { LiveActivity } from '../components/LiveActivity'
import { MODULES, evidenceLabel, moduleName } from '../lib/modules'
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
  const { siteFor } = useRegion()
  // Budget planning is for researchers, agencies and admins
  const { role } = useAuth()
  const canOptimise = role === 'researcher' || role === 'agency' || role === 'admin'
  const [data, setData] = useState<OverviewData | null>(null)
  const [error, setError] = useState<string | null>(null)

  // Ask for the sites chosen in each module, so the figures match the module pages
  const q = new URLSearchParams()
  for (const m of ['aquatrace', 'methanemap', 'mineregen'] as const) {
    const id = siteFor(m)
    if (id) q.set(m, id)
  }
  const query = q.toString()

  const load = () => {
    setError(null)
    apiFetch<OverviewData>(`/api/dashboard/overview${query ? `?${query}` : ''}`)
      .then(setData)
      .catch((e) => setError(e.message))
  }

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { load() }, [query])

  if (error) return <div className="max-w-7xl mx-auto p-4"><ErrorState message={error} onRetry={load} /></div>
  if (!data) return <div className="max-w-7xl mx-auto p-4"><LoadingState /></div>

  const { aquatrace, methanemap, mineregen } = data.modules

  // Only label a module's data class if it differs from the page-level label
  const differs = (cls: string) => cls !== data.evidence.class

  const cards = [
    {
      key: 'aquatrace' as const,
      figure: `${aquatrace.exceeding_wells} of ${aquatrace.total_wells}`,
      unit: 'wells',
      cls: aquatrace.evidence_class,
      text: mode === 'public'
        ? 'Wells with at least one reading above the drinking-water limit.'
        : `Wells exceeding a BIS IS 10500:2012 permissible limit (${aquatrace.unit}).`,
    },
    {
      key: 'methanemap' as const,
      figure: `${methanemap.anomaly_count} of ${methanemap.valid_days}`,
      unit: 'days',
      cls: methanemap.evidence_class,
      text: mode === 'public'
        ? 'Days with unusually high methane over the landfill. A reason to check, not proof of a leak.'
        : `Potential anomaly days out of ${methanemap.valid_days} valid observation days (${methanemap.unit}).`,
    },
    {
      key: 'mineregen' as const,
      figure: `${mineregen.loss_ha}`,
      unit: 'ha lost',
      cls: mineregen.evidence_class,
      text: mode === 'public'
        ? `Hectares that lost green cover inside the mine. ${mineregen.gain_ha} ha gained cover.`
        : `NDVI loss ${mineregen.loss_ha} ha, gain ${mineregen.gain_ha} ha (${mineregen.unit}).`,
    },
  ]

  return (
    <div>
      <SyntheticBanner show={data.evidence.class === 'SYNTHETIC'} />
      <div className="mx-auto max-w-7xl space-y-10 px-4 py-8 sm:px-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold">Overview</h1>
            <p className="mt-1 max-w-2xl text-muted">
              {mode === 'public'
                ? 'Three separate checks on the demo regions, and the fixes ranked highest for funding.'
                : 'Module metrics in their own units. They are never combined into a single score.'}
            </p>
          </div>
          <EvidenceBadge evidence={data.evidence} />
        </div>

        <div className="grid gap-4 md:grid-cols-3">
          {cards.map((c) => {
            const m = MODULES[c.key]
            return (
              <Link key={c.key} to={m.path} className="group block h-full hover:border-ink/40 rounded-md border border-line bg-surface p-5" style={{ boxShadow: `inset 0 3px 0 ${m.color}` }}>
                <div className="flex items-baseline justify-between gap-2">
                  <h2 className="font-semibold group-hover:underline">{m.name}</h2>
                  <span className={`text-sm ${m.text}`}>{m.subject}</span>
                </div>
                <div className="mt-4 flex items-baseline gap-2">
                  <span className="font-display text-4xl font-bold tabular-nums" style={{ fontStretch: '80%' }}>{c.figure}</span>
                  <span className="text-muted">{c.unit}</span>
                </div>
                <p className="mt-2 text-sm leading-relaxed text-muted">{c.text}</p>
                {differs(c.cls) && <p className="mt-2 text-xs font-semibold">{evidenceLabel(c.cls)} data</p>}
              </Link>
            )
          })}
        </div>

        <LiveActivity region={siteFor('mineregen')} />

        <section>
          <div className="flex flex-wrap items-baseline justify-between gap-3 border-b border-ink pb-2">
            <h2 className="text-xl font-bold">Highest-ranked fixes</h2>
            {canOptimise && <Link to="/optimise" className="link text-sm">Change budget or priorities</Link>}
          </div>
          <ol className="divide-y divide-line">
            {data.top_interventions.map((it) => (
              <li key={it.id} className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 py-3">
                <div>
                  <div className="font-medium">{it.name}</div>
                  <div className="text-sm text-muted">
                    <span className={MODULES[it.module as keyof typeof MODULES]?.text}>{moduleName(it.module)}</span>. {it.reason}
                  </div>
                </div>
                <div className="font-semibold tabular-nums">₹{it.cost_inr.toLocaleString('en-IN')}</div>
              </li>
            ))}
          </ol>
        </section>
      </div>
    </div>
  )
}
