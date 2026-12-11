import { Link, useNavigate } from 'react-router-dom'
import { useMode } from '../context/ModeContext'
import { MODULES, ModuleKey } from '../lib/modules'
import { DescentHero } from '../components/hero/DescentHero'
import { CursorTrail } from '../components/motion/CursorTrail'
import { Reveal } from '../components/motion/Reveal'

const MODULE_ORDER: ModuleKey[] = ['aquatrace', 'methanemap', 'mineregen']

const EVIDENCE = [
  { cls: 'Observed', desc: 'Measured directly, such as a lab result from a well sample.' },
  { cls: 'Derived', desc: 'Calculated from measurements, such as hectares of vegetation lost.' },
  { cls: 'Modelled', desc: 'Estimated by a model, such as nitrate levels between wells.' },
  { cls: 'Synthetic', desc: 'Made-up demo data. All three demo regions currently use it.' },
]

const STEPS = [
  'Pick a region.',
  'Load its well samples, satellite readings or imagery.',
  'Check each dataset against its own limits or trend.',
  'Flag readings that need a closer look.',
  'Score possible fixes on urgency, impact, confidence and cost.',
  'Pick the set of fixes that does the most within your budget.',
]

export function Welcome() {
  const { chooseMode } = useMode()
  const navigate = useNavigate()

  const enterApp = (m: 'public' | 'technical') => {
    chooseMode(m)
    navigate('/overview')
  }

  return (
    <div className="min-h-screen bg-paper">
      <CursorTrail />
      <header className="absolute inset-x-0 top-0 z-20">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4 sm:px-6">
          <span className="font-display text-lg font-bold text-white" style={{ fontStretch: '88%' }}>
            TerraSentinel
          </span>
          <nav className="flex items-center gap-5 text-sm">
            <a href="#modules" className="nav-underline hidden text-white/75 hover:text-white sm:inline">Modules</a>
            <a href="#evidence" className="nav-underline hidden text-white/75 hover:text-white sm:inline">Evidence</a>
            <a href="#ranking" className="nav-underline hidden text-white/75 hover:text-white sm:inline">How ranking works</a>
            <Link to="/login" className="btn rounded-md border border-white/40 px-3 py-1.5 text-white hover:border-white hover:bg-white/10">Sign in</Link>
          </nav>
        </div>
      </header>

      <main>
        <DescentHero
          intro={
            <div className="text-white">
              <h1 className="max-w-4xl text-balance text-4xl font-bold leading-[1.05] text-white sm:text-6xl" style={{ fontStretch: '78%' }}>
                Groundwater, landfill methane and mine land, each checked on its own terms
              </h1>
              <p className="mt-5 max-w-2xl text-lg leading-relaxed text-white/80">
                TerraSentinel looks at three kinds of environmental damage separately, says how far each
                result can be trusted, and ranks which fixes to fund first.
              </p>
              <div className="mt-8 flex flex-wrap gap-3">
                <button type="button" onClick={() => enterApp('public')} className="btn-primary px-5 py-2.5">
                  Open the dashboard
                </button>
                <button type="button" onClick={() => enterApp('technical')} className="btn rounded-md border border-white/50 px-5 py-2.5 text-white hover:border-white hover:bg-white/10">
                  Open with technical detail
                </button>
              </div>
            </div>
          }
        />

        {/* What each module checks, and what it cannot tell you */}
        <section id="modules" className="mx-auto max-w-6xl scroll-mt-4 px-4 py-16 sm:px-6">
          <Reveal>
            <h2 className="text-3xl font-bold">What each module checks</h2>
          </Reveal>
          <Reveal className="mt-8 overflow-hidden rounded-md border border-line bg-white" delay={80}>
            <div className="hidden grid-cols-[180px_1fr_1fr] gap-6 border-b border-line px-5 py-2.5 text-sm font-medium text-muted md:grid">
              <span>Module</span>
              <span>What it checks</span>
              <span>What it cannot tell you</span>
            </div>
            {MODULE_ORDER.map((key) => {
              const m = MODULES[key]
              return (
                <Link
                  key={key}
                  to={m.path}
                  className="row-slide group grid gap-2 border-b border-line px-5 py-5 last:border-b-0 hover:bg-paper md:grid-cols-[180px_1fr_1fr] md:gap-6"
                  style={{ boxShadow: `inset 4px 0 0 ${m.color}`, ['--row-color' as string]: m.color }}
                >
                  <div>
                    <div className="font-display text-lg font-bold group-hover:underline" style={{ fontStretch: '88%' }}>
                      {m.name}
                    </div>
                    <div className={`text-sm font-medium ${m.text}`}>{m.subject}</div>
                  </div>
                  <p className="text-sm leading-relaxed text-ink">{m.measures}</p>
                  <p className="text-sm leading-relaxed text-muted">{m.limitation}</p>
                </Link>
              )
            })}
          </Reveal>
        </section>

        {/* Why the modules are never merged */}
        <section className="border-t border-line bg-white">
          <div className="mx-auto grid max-w-6xl gap-10 px-4 py-16 sm:px-6 md:grid-cols-2">
            <Reveal>
              <h2 className="text-3xl font-bold">Why there is no single pollution score</h2>
              <p className="mt-4 leading-relaxed text-muted">
                Nitrate in a well, methane over a landfill and lost vegetation on a mine are measured
                in different units with different levels of certainty. Adding them into one number would
                hide that. Each module keeps its own result; they only meet when the fixes they suggest
                are compared for funding.
              </p>
            </Reveal>
            <Reveal delay={120}>
              <h3 className="text-lg font-bold">Each fix is scored on</h3>
              <dl className="mt-3 divide-y divide-line border-y border-line text-sm">
                {[
                  ['Urgency', 'How soon harm is likely if nothing is done.'],
                  ['Impact', 'How much the fix is expected to reduce the problem.'],
                  ['Confidence', 'How strong the evidence behind it is.'],
                  ['Feasibility', 'How practical it is to carry out.'],
                ].map(([term, desc]) => (
                  <div key={term} className="grid grid-cols-[110px_1fr] gap-4 py-3">
                    <dt className="font-semibold">{term}</dt>
                    <dd className="text-muted">{desc}</dd>
                  </div>
                ))}
              </dl>
              <p className="mt-3 text-sm text-muted">
                You set how much each one counts. Every fix that is left out shows the reason.
              </p>
            </Reveal>
          </div>
        </section>

        {/* Evidence classes */}
        <section id="evidence" className="border-t border-line">
          <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
            <h2 className="text-3xl font-bold">Every result says where it came from</h2>
            <p className="mt-3 max-w-2xl leading-relaxed text-muted">
              Results carry one of four labels, so a measured value is never mistaken for an estimate.
            </p>
            <dl className="mt-8 grid gap-x-10 gap-y-6 sm:grid-cols-2">
              {EVIDENCE.map((e, i) => (
                <Reveal key={e.cls} className="border-t-2 border-ink pt-3" delay={i * 90}>
                  <dt className="font-display text-lg font-bold" style={{ fontStretch: '88%' }}>{e.cls}</dt>
                  <dd className="mt-1 text-sm leading-relaxed text-muted">{e.desc}</dd>
                </Reveal>
              ))}
            </dl>
          </div>
        </section>

        {/* The ranking process is a real sequence, so it is a numbered list */}
        <section id="ranking" className="border-t border-line bg-white">
          <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
            <h2 className="text-3xl font-bold">How a ranking is made</h2>
            <ol className="mt-8 list-decimal gap-x-12 pl-5 marker:font-semibold marker:text-muted sm:columns-2">
              {STEPS.map((step, i) => (
                <Reveal as="li" key={step} className="break-inside-avoid pb-3 pl-2 leading-relaxed" delay={i * 70}>{step}</Reveal>
              ))}
            </ol>
          </div>
        </section>
      </main>

      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-8 text-sm text-muted sm:px-6">
          <span>Built by Team NullVector. The demo regions use synthetic data.</span>
          <button type="button" onClick={() => enterApp('public')} className="link">
            Open the dashboard
          </button>
        </div>
      </footer>
    </div>
  )
}
