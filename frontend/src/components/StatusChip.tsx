import { WaterStatus } from '../types'

const CONFIG: Record<WaterStatus, { label: string; icon: string; cls: string }> = {
  WITHIN: { label: 'Within limit', icon: '✓', cls: 'bg-blue-50 text-blue-800 border-blue-200' },
  ABOVE_ACCEPTABLE: { label: 'Above acceptable', icon: '!', cls: 'bg-amber-50 text-amber-800 border-amber-200' },
  ABOVE_PERMISSIBLE: { label: 'Above permissible', icon: '✕', cls: 'bg-red-50 text-red-800 border-red-200' },
  NOT_MEASURED: { label: 'Not measured', icon: '–', cls: 'bg-slate-100 text-slate-700 border-slate-200' },
}

export function StatusChip({ status }: { status: WaterStatus }) {
  const c = CONFIG[status] || CONFIG.NOT_MEASURED
  return (
    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium border ${c.cls}`}>
      <span aria-hidden="true">{c.icon}</span>
      <span>{c.label}</span>
    </span>
  )
}
