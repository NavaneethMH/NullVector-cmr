import { useEffect, useState } from 'react'

export function LoadingState({ label = 'Loading environmental data...' }: { label?: string }) {
  const [slow, setSlow] = useState(false)
  useEffect(() => {
    const t = setTimeout(() => setSlow(true), 3000)
    return () => clearTimeout(t)
  }, [])

  return (
    <div className="p-6 space-y-3 animate-pulse">
      <div className="h-5 bg-slate-200 rounded w-1/3" />
      <div className="h-24 bg-slate-200 rounded w-full" />
      <p className="text-xs text-slate-500">
        {slow ? 'The server may be waking up…' : label}
      </p>
    </div>
  )
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="p-6 rounded-xl border border-red-200 bg-red-50 text-red-900 space-y-3">
      <p className="text-sm font-medium">Can't reach the server: {message}</p>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-red-700 text-white hover:bg-red-800"
        >
          Retry
        </button>
      )}
    </div>
  )
}
