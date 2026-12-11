import { useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { motion, useScroll, useTransform } from 'framer-motion'
import { ArrowRight, Droplets, Flame, Trees, SlidersHorizontal, ShieldCheck, Compass } from 'lucide-react'
import { useMode } from '../context/ModeContext'

export function Welcome() {
  const { chooseMode } = useMode()
  const navigate = useNavigate()
  const heroRef = useRef<HTMLDivElement | null>(null)
  const { scrollYProgress } = useScroll({ target: heroRef, offset: ['start start', 'end start'] })
  const bgY = useTransform(scrollYProgress, [0, 1], ['0%', '18%'])

  const enterApp = (m: 'public' | 'technical') => {
    chooseMode(m)
    navigate('/overview')
  }

  return (
    <div className="min-h-screen bg-[#091815] text-slate-100 selection:bg-teal-700 selection:text-white">
      {/* Subtle Top Navigation */}
      <header className="sticky top-0 z-40 backdrop-blur-md bg-[#091815]/85 border-b border-emerald-950/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2 font-bold tracking-tight text-lg text-white">
            <Compass className="w-5 h-5 text-teal-400" aria-hidden="true" />
            <span>TerraSentinel</span>
          </div>
          <nav className="hidden md:flex items-center gap-6 text-sm text-slate-300">
            <a href="#modules" className="hover:text-white">Modules</a>
            <a href="#connected" className="hover:text-white">Connected Intelligence</a>
            <a href="#evidence" className="hover:text-white">Evidence</a>
            <a href="#how-it-works" className="hover:text-white">How It Works</a>
          </nav>
          <button
            type="button"
            onClick={() => enterApp('public')}
            className="px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold bg-teal-700 hover:bg-teal-600 text-white transition-colors"
          >
            Enter TerraSentinel
          </button>
        </div>
      </header>

      {/* 1. Cinematic Hero */}
      <section ref={heroRef} className="relative overflow-hidden min-h-[82vh] flex items-center">
        <motion.div
          style={{ y: bgY }}
          aria-hidden="true"
          className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,_#134E4A_0%,_#091815_55%,_#050D0B_100%)] opacity-90"
        />
        <div className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6 py-20 space-y-8">
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 }}
            className="max-w-3xl space-y-5"
          >
            <span className="inline-block px-3 py-1 rounded-full text-xs font-semibold tracking-wide uppercase bg-teal-950/90 text-teal-300 border border-teal-800/70">
              Environmental Risk Intelligence &amp; Intervention Optimisation
            </span>
            <h1 className="text-4xl sm:text-5xl lg:text-6xl font-bold tracking-tight text-white leading-tight">
              Understand the Environment. Prioritise the Action.
            </h1>
            <p className="text-base sm:text-lg text-slate-300 leading-relaxed">
              An AI-powered environmental intelligence platform connecting air, water and land insights to identify environmental threats, understand their progression and prioritise meaningful interventions.
            </p>
          </motion.div>

          <div className="flex flex-wrap items-center gap-4">
            <button
              type="button"
              onClick={() => enterApp('public')}
              className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl font-semibold bg-teal-700 hover:bg-teal-600 text-white transition-colors"
            >
              <span>Explore the Platform</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => enterApp('technical')}
              className="px-5 py-3.5 rounded-xl font-semibold border border-teal-700/80 text-teal-200 hover:bg-teal-950/60 transition-colors"
            >
              Technical Mode
            </button>
            <a
              href="#how-it-works"
              className="px-4 py-3 text-sm font-medium text-slate-300 hover:text-white underline underline-offset-4"
            >
              Discover How It Works
            </a>
          </div>
        </div>
      </section>

      {/* 2. Three Core Modules */}
      <section id="modules" className="max-w-7xl mx-auto px-4 sm:px-6 py-20 space-y-10">
        <div className="max-w-2xl space-y-2">
          <h2 className="text-2xl sm:text-3xl font-bold text-white">Three Environmental Intelligence Modules</h2>
          <p className="text-sm sm:text-base text-slate-300">
            Each domain is analysed with transparent, domain-appropriate methods and explicit limitations.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            className="p-6 rounded-2xl bg-[#0F241F] border border-emerald-900/70 space-y-4 flex flex-col justify-between"
          >
            <div className="space-y-3">
              <Droplets className="w-7 h-7 text-sky-400" aria-hidden="true" />
              <h3 className="text-xl font-bold text-white">AquaTrace</h3>
              <p className="text-sm text-slate-300">
                Groundwater contamination intelligence. Analyse available water-quality measurements against BIS IS 10500:2012 limits, identify concerning patterns and understand monitoring gaps.
              </p>
              <p className="text-xs text-slate-400">
                Limitation: Nearby well results do not certify household drinking-water safety.
              </p>
            </div>
            <button type="button" onClick={() => navigate('/aquatrace')} className="text-sm font-semibold text-teal-300 hover:text-teal-200 inline-flex items-center gap-1">
              Open AquaTrace <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ delay: 0.08 }}
            className="p-6 rounded-2xl bg-[#0F241F] border border-emerald-900/70 space-y-4 flex flex-col justify-between"
          >
            <div className="space-y-3">
              <Flame className="w-7 h-7 text-amber-400" aria-hidden="true" />
              <h3 className="text-xl font-bold text-white">MethaneMap</h3>
              <p className="text-sm text-slate-300">
                Landfill methane intelligence. Analyse available satellite observations and identify potential methane anomalies requiring further investigation.
              </p>
              <p className="text-xs text-slate-400">
                Limitation: Coarse satellite pixels (~5.5 × 7 km) indicate area-level signals, not confirmed leaks.
              </p>
            </div>
            <button type="button" onClick={() => navigate('/methanemap')} className="text-sm font-semibold text-teal-300 hover:text-teal-200 inline-flex items-center gap-1">
              Open MethaneMap <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ delay: 0.16 }}
            className="p-6 rounded-2xl bg-[#0F241F] border border-emerald-900/70 space-y-4 flex flex-col justify-between"
          >
            <div className="space-y-3">
              <Trees className="w-7 h-7 text-emerald-400" aria-hidden="true" />
              <h3 className="text-xl font-bold text-white">MineRegen</h3>
              <p className="text-sm text-slate-300">
                Mining land degradation and restoration intelligence. Examine land-cover changes, NDVI vegetation patterns and potential restoration priorities.
              </p>
              <p className="text-xs text-slate-400">
                Limitation: Vegetation greenness recovery does not prove soil or groundwater safety.
              </p>
            </div>
            <button type="button" onClick={() => navigate('/mineregen')} className="text-sm font-semibold text-teal-300 hover:text-teal-200 inline-flex items-center gap-1">
              Open MineRegen <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </motion.div>
        </div>
      </section>

      {/* 3. Connected Intelligence & Optimisation */}
      <section id="connected" className="bg-[#0C1E1A] border-y border-emerald-950 py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 grid grid-cols-1 lg:grid-cols-2 gap-10 items-center">
          <div className="space-y-4">
            <h2 className="text-2xl sm:text-3xl font-bold text-white">Connected Intelligence, Independent Science</h2>
            <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
              AquaTrace, MethaneMap and MineRegen remain scientifically independent—never combined into an artificial single pollution score. Instead, they feed into a shared <strong>Environmental Intervention Optimisation Engine</strong>.
            </p>
            <pre className="p-4 rounded-xl bg-[#07120F] border border-emerald-900/70 text-xs sm:text-sm text-teal-300 overflow-x-auto">
{`AquaTrace  ─┐
MethaneMap ─┼── Environmental Intelligence ── Intervention Optimisation
MineRegen  ─┘`}
            </pre>
          </div>

          <div className="p-6 rounded-2xl bg-[#0F241F] border border-emerald-900/70 space-y-4">
            <div className="flex items-center gap-2 text-teal-300 font-semibold text-sm">
              <SlidersHorizontal className="w-5 h-5" aria-hidden="true" />
              <span>Shared Intervention Optimisation Engine</span>
            </div>
            <ul className="space-y-2 text-sm text-slate-300 list-disc pl-5">
              <li>Multi-criteria decision analysis (MCDA) across urgency, expected impact, evidence confidence and feasibility.</li>
              <li>Transparent intervention costs and documented rating basis.</li>
              <li>Budget-constrained 0/1 knapsack selection with clear reasons for every selected and unselected action.</li>
            </ul>
          </div>
        </div>
      </section>

      {/* 4. Evidence & Scientific Transparency */}
      <section id="evidence" className="max-w-7xl mx-auto px-4 sm:px-6 py-20 space-y-8">
        <div className="max-w-2xl space-y-2">
          <div className="flex items-center gap-2 text-teal-300 text-sm font-semibold">
            <ShieldCheck className="w-5 h-5" aria-hidden="true" />
            <span>Scientific Transparency</span>
          </div>
          <h2 className="text-2xl sm:text-3xl font-bold text-white">Every Result Carries an Evidence Class</h2>
          <p className="text-sm text-slate-300">
            TerraSentinel clearly distinguishes direct measurements from derived calculations, model estimates and demonstration data.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            { cls: 'OBSERVED', desc: 'Directly available measurements or observations.', color: 'border-sky-700/70 text-sky-300' },
            { cls: 'DERIVED', desc: 'Results calculated from available observations.', color: 'border-teal-700/70 text-teal-300' },
            { cls: 'MODELLED', desc: 'Results estimated using analytical or predictive models.', color: 'border-purple-700/70 text-purple-300' },
            { cls: 'SYNTHETIC', desc: 'Demonstration or testing data, clearly labelled.', color: 'border-amber-700/70 text-amber-300' },
          ].map((e) => (
            <div key={e.cls} className={`p-5 rounded-xl bg-[#0F241F] border ${e.color} space-y-2`}>
              <div className="text-xs font-bold tracking-wider">{e.cls}</div>
              <p className="text-sm text-slate-300">{e.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* 5. How TerraSentinel Works */}
      <section id="how-it-works" className="bg-[#0C1E1A] border-y border-emerald-950 py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-8">
          <h2 className="text-2xl sm:text-3xl font-bold text-white">How TerraSentinel Works</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {[
              '1. Select an environmental region.',
              '2. Retrieve or provide available environmental data.',
              '3. Analyse environmental conditions.',
              '4. Identify patterns, anomalies and potential risks.',
              '5. Evaluate possible interventions.',
              '6. Prioritise actions within available budgets.',
            ].map((step) => (
              <div key={step} className="p-4 rounded-xl bg-[#0F241F] border border-emerald-900/70 text-sm font-medium text-slate-200">
                {step}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 6. Final CTA */}
      <section className="max-w-4xl mx-auto px-4 sm:px-6 py-24 text-center space-y-6">
        <h2 className="text-2xl sm:text-4xl font-bold text-white">
          One Platform. Connected Environmental Intelligence. Prioritized Action.
        </h2>
        <button
          type="button"
          onClick={() => enterApp('public')}
          className="inline-flex items-center gap-2 px-7 py-3.5 rounded-xl font-semibold bg-teal-700 hover:bg-teal-600 text-white transition-colors"
        >
          <span>Enter TerraSentinel</span>
          <ArrowRight className="w-4 h-4" aria-hidden="true" />
        </button>
      </section>
    </div>
  )
}
