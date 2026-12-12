import { createContext, ReactNode, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { API_BASE, apiFetch } from '../api/client'

export interface IngestionJob {
  job_id: string
  source: string
  region: string
  dataset: string
  acquisition_date: string
  status: 'PENDING' | 'RUNNING' | 'COMPLETED' | 'FAILED' | string
  error: string | null
  created_at: string | null
  updated_at: string | null
}

export interface LiveEvent {
  id: number
  at: Date
  job: IngestionJob
}

type Status = 'connecting' | 'live' | 'offline'

interface LiveFeed {
  status: Status
  jobs: IngestionJob[] | null
  jobsError: string | null
  lastRefresh: string | null
  readOnly: boolean
  events: LiveEvent[]
  toasts: LiveEvent[]
  dismissToast: (id: number) => void
  reconnect: () => void
}

const Ctx = createContext<LiveFeed | null>(null)

// Hosts without WebSockets (such as Vercel functions) set VITE_LIVE_SOCKET=off at build time
export const SOCKET_ENABLED = import.meta.env.VITE_LIVE_SOCKET !== 'off'

const PING_EVERY = 20_000
// If nothing at all (not even a pong) arrives for this long, the link is treated as dead
const SILENCE_LIMIT = 45_000

// One WebSocket for the whole app. Before this, every badge opened its own socket
// and never reconnected after a drop.
export function LiveFeedProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<Status>(SOCKET_ENABLED ? 'connecting' : 'offline')
  const [jobs, setJobs] = useState<IngestionJob[] | null>(null)
  const [jobsError, setJobsError] = useState<string | null>(null)
  const [lastRefresh, setLastRefresh] = useState<string | null>(null)
  const [readOnly, setReadOnly] = useState(false)
  const [events, setEvents] = useState<LiveEvent[]>([])
  const [toasts, setToasts] = useState<LiveEvent[]>([])

  const wsRef = useRef<WebSocket | null>(null)
  const attempt = useRef(0)
  const retryTimer = useRef<number | undefined>(undefined)
  const pingTimer = useRef<number | undefined>(undefined)
  const lastHeard = useRef(Date.now())
  const eventId = useRef(0)
  const stopped = useRef(false)
  const openedBefore = useRef(false)

  // The socket only pushes changes; the current list comes from the REST endpoint
  const loadJobs = useCallback(() => {
    apiFetch<{ jobs: IngestionJob[]; last_refresh: string | null; read_only?: boolean }>('/api/live/jobs')
      .then((r) => {
        setJobs(r.jobs)
        setReadOnly(!!r.read_only)
        setLastRefresh(r.last_refresh)
        setJobsError(null)
      })
      .catch((e: Error) => setJobsError(e.message))
  }, [])

  const onJob = useCallback((job: IngestionJob) => {
    setJobs((prev) => [job, ...(prev ?? []).filter((j) => j.job_id !== job.job_id)].slice(0, 20))
    if (job.status === 'COMPLETED' && job.updated_at) setLastRefresh(job.updated_at)
    const ev = { id: ++eventId.current, at: new Date(), job }
    setEvents((prev) => [ev, ...prev].slice(0, 30))
    // Only finished jobs are worth interrupting someone for
    if (job.status === 'COMPLETED' || job.status === 'FAILED') setToasts((prev) => [...prev, ev].slice(-3))
  }, [])

  const connect = useCallback(() => {
    if (!SOCKET_ENABLED) return
    window.clearTimeout(retryTimer.current)
    wsRef.current?.close()
    setStatus('connecting')
    let ws: WebSocket
    try {
      ws = new WebSocket(API_BASE.replace(/^http/, 'ws') + '/ws/live/status')
    } catch {
      setStatus('offline')
      return
    }
    wsRef.current = ws

    ws.onopen = () => {
      attempt.current = 0
      lastHeard.current = Date.now()
      setStatus('live')
      // The list is loaded once at start; after a drop, reload it to catch missed changes
      if (openedBefore.current) loadJobs()
      openedBefore.current = true
      window.clearInterval(pingTimer.current)
      pingTimer.current = window.setInterval(() => {
        if (Date.now() - lastHeard.current > SILENCE_LIMIT) {
          ws.close()
          return
        }
        if (ws.readyState === WebSocket.OPEN) ws.send('ping')
      }, PING_EVERY)
    }
    ws.onmessage = (msg) => {
      lastHeard.current = Date.now()
      try {
        const data = JSON.parse(msg.data)
        if (data.event === 'job_update' && data.job) onJob(data.job)
      } catch {
        // Ignore anything that is not JSON
      }
    }
    ws.onclose = () => {
      window.clearInterval(pingTimer.current)
      if (wsRef.current !== ws) return
      setStatus('offline')
      if (stopped.current) return
      // Wait 1 s, 2 s, 4 s ... up to 30 s between tries, with a little randomness
      const delay = Math.min(30_000, 1000 * 2 ** attempt.current) * (0.8 + Math.random() * 0.4)
      attempt.current += 1
      retryTimer.current = window.setTimeout(connect, delay)
    }
    ws.onerror = () => ws.close()
  }, [loadJobs, onJob])

  // Without a live socket (e.g. on Vercel), re-check while a refresh is still pending or running
  const active = (jobs ?? []).some((j) => j.status === 'PENDING' || j.status === 'RUNNING')
  useEffect(() => {
    if (!active || status === 'live') return
    const id = window.setInterval(loadJobs, 15_000)
    return () => window.clearInterval(id)
  }, [active, status, loadJobs])

  useEffect(() => {
    stopped.current = false
    connect()
    loadJobs()
    // Coming back online or returning to the tab: try again straight away
    const retryNow = () => {
      if (wsRef.current?.readyState !== WebSocket.OPEN) {
        attempt.current = 0
        connect()
      }
    }
    const onVisible = () => document.visibilityState === 'visible' && retryNow()
    window.addEventListener('online', retryNow)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      stopped.current = true
      window.clearTimeout(retryTimer.current)
      window.clearInterval(pingTimer.current)
      window.removeEventListener('online', retryNow)
      document.removeEventListener('visibilitychange', onVisible)
      const ws = wsRef.current
      wsRef.current = null
      ws?.close()
    }
  }, [connect, loadJobs])

  const dismissToast = useCallback((id: number) => setToasts((prev) => prev.filter((t) => t.id !== id)), [])
  const reconnect = useCallback(() => {
    attempt.current = 0
    connect()
  }, [connect])

  return (
    <Ctx.Provider value={{ status, jobs, jobsError, lastRefresh, readOnly, events, toasts, dismissToast, reconnect }}>
      {children}
    </Ctx.Provider>
  )
}

export function useLiveFeed(): LiveFeed {
  const v = useContext(Ctx)
  if (!v) throw new Error('useLiveFeed must be used inside LiveFeedProvider')
  return v
}
