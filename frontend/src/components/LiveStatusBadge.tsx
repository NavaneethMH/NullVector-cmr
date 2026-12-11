import { useEffect, useState } from 'react'
import { API_BASE } from '../api/client'

export function LiveStatusBadge() {
  const [status, setStatus] = useState<'connecting' | 'live' | 'offline'>('connecting')

  useEffect(() => {
    const wsUrl = API_BASE.replace(/^http/, 'ws') + '/ws/live/status'
    let ws: WebSocket | null = null
    try {
      ws = new WebSocket(wsUrl)
      ws.onopen = () => setStatus('live')
      ws.onerror = () => setStatus('offline')
      ws.onclose = () => setStatus('offline')
    } catch {
      setStatus('offline')
    }
    return () => {
      ws?.close()
    }
  }, [])

  const dot = status === 'live' ? 'bg-land' : status === 'connecting' ? 'bg-methane' : 'bg-muted/50'
  const label = status === 'live' ? 'Live updates on' : status === 'connecting' ? 'Connecting…' : 'Live updates off'

  return (
    <span className="inline-flex items-center gap-1.5 text-xs text-muted" role="status">
      <span className={`h-2 w-2 rounded-full ${dot}`} aria-hidden="true" />
      {label}
    </span>
  )
}
