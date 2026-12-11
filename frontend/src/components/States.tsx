import { useEffect, useState } from 'react'

export function LoadingState({ label = 'Loading data…' }: { label?: string }) {
  const [slow, setSlow] = useState(false)
  useEffect(() => {
    const t = setTimeout(() => setSlow(true), 3000)
    return () => clearTimeout(t)
  }, [])

  return (
    <div className="space-y-3 p-6" role="status">
      <div className="h-5 w-1/3 animate-pulse rounded bg-line motion-reduce:animate-none" />
      <div className="h-24 w-full animate-pulse rounded bg-line motion-reduce:animate-none" />
      <p className="text-sm text-muted">
        {slow ? 'Still loading. The server may be starting up, which can take up to a minute.' : label}
      </p>
    </div>
  )
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="space-y-3 rounded-md border border-[#E5B8B8] bg-[#FBEDED] p-5 text-[#7A1A1A]" role="alert">
      <p className="text-sm"><strong className="font-semibold">Could not load this page.</strong> {message}</p>
      {onRetry && (
        <button type="button" onClick={onRetry} className="btn bg-[#A61B1B] px-3 py-1.5 text-white hover:bg-[#861515]">
          Try again
        </button>
      )}
    </div>
  )
}
