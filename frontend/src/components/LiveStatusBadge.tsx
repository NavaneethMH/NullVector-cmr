import { useLiveFeed } from '../context/LiveFeedContext'

export function LiveStatusBadge() {
  const { status, reconnect } = useLiveFeed()

  const dot = status === 'live' ? 'bg-land live-pulse' : status === 'connecting' ? 'bg-methane' : 'bg-muted/50'
  const label = status === 'live' ? 'Live updates on' : status === 'connecting' ? 'Connecting…' : 'Live updates off'

  return (
    <span className="inline-flex items-center gap-1.5 text-xs text-muted" role="status">
      <span className={`h-2 w-2 rounded-full ${dot}`} aria-hidden="true" />
      {label}
      {status === 'offline' && (
        <button type="button" onClick={reconnect} className="font-semibold text-accent hover:underline">
          Retry
        </button>
      )}
    </span>
  )
}
