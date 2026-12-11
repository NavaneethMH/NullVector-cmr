import { MODULES } from '../lib/modules'

const METHODS: Record<keyof typeof MODULES, string> = {
  aquatrace:
    'Rule-based checks against BIS IS 10500:2012 drinking-water limits, plus inverse distance weighting (IDW) to estimate levels between wells.',
  methanemap:
    'A rolling 60-day z-score on the satellite methane (XCH4) time series. Days far above the recent pattern are flagged.',
  mineregen:
    'Sentinel-2 NDVI change detection with ±0.2 thresholds, reported as hectares of loss and gain.',
}

export function About() {
  return (
    <div className="mx-auto max-w-3xl space-y-12 px-4 py-8 sm:px-6">
      <div>
        <h1 className="text-3xl font-bold">Data sources, methods and limits</h1>
        <p className="mt-2 leading-relaxed text-muted">
          What each part of TerraSentinel does, how it does it, and what its results cannot show.
        </p>
      </div>

      <section>
        <h2 className="border-b border-ink pb-2 text-xl font-bold">Modules</h2>
        <dl className="divide-y divide-line">
          {(Object.keys(MODULES) as (keyof typeof MODULES)[]).map((key) => {
            const m = MODULES[key]
            return (
              <div key={key} className="py-4">
                <dt className="font-semibold">
                  {m.name} <span className={`font-normal ${m.text}`}>{m.subject}</span>
                </dt>
                <dd className="mt-1 space-y-1 text-sm leading-relaxed text-muted">
                  <p>{METHODS[key]}</p>
                  <p><span className="font-semibold text-ink">Limit:</span> {m.limitation}</p>
                </dd>
              </div>
            )
          })}
          <div className="py-4">
            <dt className="font-semibold">Optimise</dt>
            <dd className="mt-1 text-sm leading-relaxed text-muted">
              Each candidate fix gets a weighted score (multi-criteria decision analysis). A 0/1 knapsack then picks the
              set with the highest total score that fits the budget.
            </dd>
          </div>
        </dl>
      </section>

      <section>
        <h2 className="border-b border-ink pb-2 text-xl font-bold">Evidence labels</h2>
        <p className="mt-3 text-sm leading-relaxed text-muted">
          Every result is labelled Observed, Derived, Modelled or Synthetic. The demo datasets in this version are all
          Synthetic: they show how the tool works, not the real state of these places.
        </p>
      </section>

      <section>
        <h2 className="border-b border-ink pb-2 text-xl font-bold">Team</h2>
        <p className="mt-3 text-sm text-muted">Built by Team NullVector, a team of four.</p>
      </section>
    </div>
  )
}
