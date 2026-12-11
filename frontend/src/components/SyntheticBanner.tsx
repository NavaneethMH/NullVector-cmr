export function SyntheticBanner({ show = true }: { show?: boolean }) {
  if (!show) return null
  return (
    <div
      role="status"
      className="w-full px-4 py-2 text-xs sm:text-sm font-medium text-center border-b"
      style={{ backgroundColor: '#FEF3C7', color: '#78350F', borderColor: '#FDE68A' }}
    >
      SYNTHETIC DATA — Demo data, not real environmental measurements.
    </div>
  )
}
