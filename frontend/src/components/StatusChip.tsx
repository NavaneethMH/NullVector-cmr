import { WaterStatus } from '../types'

// Colours match the well markers on the AquaTrace map; the icon carries the meaning for colour-blind readers
const CONFIG: Record<WaterStatus, { label: string; icon: string; cls: string }> = {
  WITHIN: { label: 'Within limit', icon: '✓', cls: 'text-water' },
  ABOVE_ACCEPTABLE: { label: 'Above acceptable', icon: '!', cls: 'text-methane' },
  ABOVE_PERMISSIBLE: { label: 'Above permissible', icon: '✕', cls: 'text-[#A61B1B]' },
  NOT_MEASURED: { label: 'Not measured', icon: '–', cls: 'text-muted' },
}

export function StatusChip({ status }: { status: WaterStatus }) {
  const c = CONFIG[status] || CONFIG.NOT_MEASURED
  return (
    <span className={`inline-flex items-center gap-1 whitespace-nowrap text-xs font-semibold ${c.cls}`}>
      <span aria-hidden="true">{c.icon}</span>
      <span>{c.label}</span>
    </span>
  )
}
