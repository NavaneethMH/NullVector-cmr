export function SyntheticBanner({ show = true }: { show?: boolean }) {
  if (!show) return null
  return (
    <div role="status" className="border-b border-warn/40 bg-warn/10 px-4 py-2 text-sm text-warn">
      <div className="mx-auto max-w-7xl">
        <strong className="font-semibold">Demo data.</strong> These numbers are synthetic, not real environmental measurements.
      </div>
    </div>
  )
}
