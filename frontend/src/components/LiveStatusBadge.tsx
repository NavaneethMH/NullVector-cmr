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

  const cls =
    status === 'live'
      ? 'bg-teal-50 text-teal-800 border-teal-200'
      : status === 'connecting'
      ? 'bg-amber-50 text-amber-800 border-amber-200'
      : 'bg-slate-100 text-slate-600 border-slate-200'

  return (
    <span className={`hidden sm:inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-xs font-medium border ${cls}`}>
      <span className={`w-1.5 h-1.5 rounded-full ${status === 'live' ? 'bg-teal-600' : 'bg-slate-400'}`} />
      {status === 'live' ? 'Live WS' : status === 'connecting' ? 'Connecting' : 'Offline'}
    </span>
  )
}
