import { useState } from 'react'
import { Evidence } from '../types'
import { useMode } from '../context/ModeContext'

const BADGE_STYLES: Record<string, string> = {
  OBSERVED: 'bg-blue-50 text-blue-800 border-blue-200',
  DERIVED: 'bg-teal-50 text-teal-800 border-teal-200',
  MODELLED: 'bg-purple-50 text-purple-800 border-purple-200',
  SYNTHETIC: 'bg-amber-100 text-amber-900 border-amber-300',
}

export function EvidenceBadge({ evidence }: { evidence: Evidence }) {
  const { mode } = useMode()
  const [open, setOpen] = useState(mode === 'technical')

  return (
    <div className="inline-block text-left">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold border ${BADGE_STYLES[evidence.class] || BADGE_STYLES.SYNTHETIC}`}
      >
        <span>{evidence.class}</span>
        <span className="opacity-70">{open ? '▴' : '▾'}</span>
      </button>
      {open && (
        <div className="mt-1.5 p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700 space-y-1 max-w-md">
          <div><span className="font-semibold">Source:</span> {evidence.source}</div>
          {evidence.date && <div><span className="font-semibold">Date:</span> {evidence.date}</div>}
          {evidence.coverage && <div><span className="font-semibold">Coverage:</span> {evidence.coverage}</div>}
          <div><span className="font-semibold">Limitations:</span> {evidence.limitations}</div>
        </div>
      )}
    </div>
  )
}
