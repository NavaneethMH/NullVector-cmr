import { useNavigate } from 'react-router-dom'
import { useMode } from '../context/ModeContext'

export function Welcome() {
  const { chooseMode } = useMode()
  const navigate = useNavigate()

  const pick = (m: 'public' | 'technical') => {
    chooseMode(m)
    navigate('/overview')
  }

  return (
    <main className="min-h-screen flex items-center justify-center p-6 bg-slate-50">
      <div className="max-w-xl w-full bg-white rounded-2xl border border-slate-200 shadow-sm p-8 text-center space-y-6">
        <div>
          <h1 className="text-3xl font-bold text-teal-800">TerraSentinel</h1>
          <p className="mt-2 text-slate-600 text-sm sm:text-base">
            One platform that shows environmental risks across water, air and land, states how reliable each result is, and helps decide which interventions to fund first.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <button
            type="button"
            onClick={() => pick('public')}
            className="p-5 rounded-xl border-2 border-teal-700 bg-teal-700 text-white hover:bg-teal-800 text-left space-y-1"
          >
            <div className="font-semibold text-base">I'm a resident</div>
            <div className="text-xs text-teal-100">Plain-language summaries and clear next steps</div>
          </button>
          <button
            type="button"
            onClick={() => pick('technical')}
            className="p-5 rounded-xl border-2 border-slate-300 bg-white text-slate-900 hover:border-teal-700 text-left space-y-1"
          >
            <div className="font-semibold text-base">I'm a researcher or officer</div>
            <div className="text-xs text-slate-600">Raw measurements, units, parameters, and exports</div>
          </button>
        </div>

        <button
          type="button"
          onClick={() => navigate('/about')}
          className="text-xs text-teal-700 underline hover:text-teal-900"
        >
          What data does this use?
        </button>
      </div>
    </main>
  )
}
