import { ReactNode, RefObject } from 'react'
import { BasemapKind } from '../../lib/basemap'

interface Props {
  mapRef: RefObject<HTMLDivElement | null>
  // Left panel: what this module is, the site, the headline result, layers
  panel: ReactNode
  // Right panel: details of the thing that was clicked on the map
  inspector?: ReactNode
  // Strip along the bottom: timelines and charts
  bottom?: ReactNode
  // Anything drawn over the map itself (e.g. a swipe divider)
  overlay?: ReactNode
}

// A full-screen map with panels floating over it.
// On narrow screens the map comes first and the panels stack underneath.
export function MapWorkspace({ mapRef, panel, inspector, bottom, overlay }: Props) {
  return (
    <div className="relative lg:h-[calc(100dvh-3.5rem)] lg:min-h-[600px] lg:overflow-hidden">
      <div className="relative h-[58vh] lg:absolute lg:inset-0 lg:h-auto">
        {/* z-0 gives the map its own layer, so Leaflet's panes stay under the floating panels */}
        <div className="absolute inset-0 z-0">
          <div ref={mapRef} className="h-full w-full" />
        </div>
        {overlay}
      </div>

      <aside className="glass relative z-10 m-3 space-y-5 p-5 lg:absolute lg:bottom-4 lg:left-4 lg:top-4 lg:m-0 lg:w-[360px] lg:overflow-y-auto">
        {panel}
      </aside>

      {inspector && (
        <aside className="glass relative z-10 m-3 p-5 lg:absolute lg:right-4 lg:top-4 lg:m-0 lg:max-h-[calc(100%-2rem)] lg:w-[340px] lg:overflow-y-auto">
          {inspector}
        </aside>
      )}

      {bottom && (
        <div className="glass relative z-10 m-3 p-4 lg:absolute lg:bottom-4 lg:left-[392px] lg:right-4 lg:m-0">{bottom}</div>
      )}
    </div>
  )
}

export function BasemapToggle({ value, onChange }: { value: BasemapKind; onChange: (k: BasemapKind) => void }) {
  return (
    <div className="inline-flex rounded-md border border-line bg-raised p-0.5" role="group" aria-label="Background map">
      {(['satellite', 'map'] as const).map((k) => (
        <button
          key={k}
          type="button"
          aria-pressed={value === k}
          onClick={() => onChange(k)}
          className={`rounded px-2.5 py-1 text-xs font-semibold ${value === k ? 'bg-ink text-paper' : 'text-muted hover:text-ink'}`}
        >
          {k === 'satellite' ? 'Satellite' : 'Map'}
        </button>
      ))}
    </div>
  )
}

// One line that says the data is made up, in place of the full-width banner
export function DemoDataLine() {
  return (
    <p className="rounded border border-warn/30 bg-warn/10 px-2.5 py-1.5 text-xs text-warn">
      <strong className="font-semibold">Demo data.</strong> These numbers are synthetic, not real measurements.
    </p>
  )
}
