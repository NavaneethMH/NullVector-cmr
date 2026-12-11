import { useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { Evidence } from '../types'
import { useMode } from '../context/ModeContext'
import { evidenceLabel } from '../lib/modules'

// A shape plus a colour, so the class is readable without relying on colour alone
const STYLES: Record<string, { dot: string; text: string }> = {
  OBSERVED: { dot: 'bg-water', text: 'text-water' },
  DERIVED: { dot: 'bg-land', text: 'text-land' },
  MODELLED: { dot: 'bg-[#6B4FA0]', text: 'text-[#6B4FA0]' },
  SYNTHETIC: { dot: 'bg-methane', text: 'text-methane' },
}

export function EvidenceBadge({ evidence }: { evidence: Evidence }) {
  const { mode } = useMode()
  const [open, setOpen] = useState(mode === 'technical')
  const style = STYLES[evidence.class] || STYLES.SYNTHETIC

  return (
    <div className="text-left">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        className="inline-flex items-center gap-1.5 rounded border border-line bg-white px-2 py-1 text-xs font-semibold text-ink hover:border-ink/30"
      >
        <span className={`h-2 w-2 rounded-sm ${style.dot}`} aria-hidden="true" />
        <span>{evidenceLabel(evidence.class)} data</span>
        <ChevronDown className={`h-3.5 w-3.5 text-muted transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
      </button>
      {open && (
        <dl className="mt-2 max-w-md space-y-1 border-l-2 border-line pl-3 text-xs text-muted">
          <div><dt className="inline font-semibold text-ink">Source: </dt><dd className="inline">{evidence.source}</dd></div>
          {evidence.date && <div><dt className="inline font-semibold text-ink">Date: </dt><dd className="inline">{evidence.date}</dd></div>}
          {evidence.coverage && <div><dt className="inline font-semibold text-ink">Coverage: </dt><dd className="inline">{evidence.coverage}</dd></div>}
          <div><dt className="inline font-semibold text-ink">Limitations: </dt><dd className="inline">{evidence.limitations}</dd></div>
        </dl>
      )}
    </div>
  )
}
