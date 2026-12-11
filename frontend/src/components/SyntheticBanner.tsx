export function SyntheticBanner({ show = true }: { show?: boolean }) {
  if (!show) return null
  return (
    <div role="status" className="border-b border-[#E9D3A6] bg-[#FBF1DC] px-4 py-2 text-sm text-[#6B3D0A]">
      <div className="mx-auto max-w-7xl">
        <strong className="font-semibold">Demo data.</strong> These numbers are synthetic, not real environmental measurements.
      </div>
    </div>
  )
}
