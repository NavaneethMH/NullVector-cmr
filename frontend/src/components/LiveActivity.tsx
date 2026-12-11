import { useState } from 'react'
import { RefreshCw } from 'lucide-react'
import { apiFetch } from '../api/client'
import { useLiveFeed } from '../context/LiveFeedContext'
import { LiveStatusBadge } from './LiveStatusBadge'

const STATUS_STYLE: Record<string, string> = {
  COMPLETED: 'text-land',
  FAILED: 'text-danger',
  PENDING: 'text-warn',
  RUNNING: 'text-water',
}

function timeAgo(iso: string | null): string {
  if (!iso) return 'never'
  const s = Math.round((Date.now() - new Date(iso).getTime()) / 1000)
  if (s < 60) return 'just now'
  if (s < 3600) return `${Math.round(s / 60)} min ago`
  if (s < 86400) return `${Math.round(s / 3600)} h ago`
  return new Date(iso).toLocaleDateString('en-IN')
}

// Data-refresh jobs, updated over the WebSocket without reloading the page
export function LiveActivity({ region }: { region: string }) {
  const { jobs, jobsError, lastRefresh, readOnly, events } = useLiveFeed()
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)
  const freshIds = new Set(events.slice(0, 3).map((e) => e.job.job_id))
  // A copy hosted without a database (such as the public demo) has no refresh history at all
  const notSetUp = !!jobsError && /DATABASE_URL is not configured/.test(jobsError)
  // Public copies have no sign-in, so they cannot let visitors start refreshes
  const canRequest = !notSetUp && !readOnly

  const requestRefresh = async () => {
    setBusy(true)
    setMsg(null)
    try {
      // The date is part of the job's duplicate check, so use today's
      const today = new Date().toISOString().slice(0, 10)
      await apiFetch('/api/live/trigger', {
        method: 'POST',
        body: JSON.stringify({ region, acquisition_date: today }),
      })
    } catch (e) {
      setMsg(e instanceof Error ? e.message : 'The refresh could not be requested.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="panel p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold">Data refreshes</h2>
          {!notSetUp && <p className="text-sm text-muted">Last successful refresh: {timeAgo(lastRefresh)}</p>}
        </div>
        {!notSetUp && <div className="flex items-center gap-4">
          <LiveStatusBadge />
          {canRequest && (
          <button type="button" onClick={requestRefresh} disabled={busy} className="btn-secondary">
            <RefreshCw className={`h-4 w-4 ${busy ? 'animate-spin' : ''}`} aria-hidden />
            {busy ? 'Requesting…' : 'Request refresh'}
          </button>
          )}
        </div>}
      </div>
      {readOnly && (
        <p className="mt-2 text-sm text-muted">
          Refreshes can only be started on a copy with sign-in set up. This public copy shows the stored demo data.
        </p>
      )}
      {msg && <p className="mt-3 text-sm text-danger" role="alert">{msg}</p>}

      {notSetUp ? (
        <p className="mt-2 text-sm text-muted">
          This copy is not connected to a database, so it cannot fetch new satellite data. Everything on
          this page uses the stored demo data.
        </p>
      ) : jobsError ? (
        <p className="mt-4 text-sm text-muted">The job list could not be loaded. {jobsError}</p>
      ) : jobs === null ? (
        <p className="mt-4 text-sm text-muted">Loading jobs…</p>
      ) : jobs.length === 0 && readOnly ? null : jobs.length === 0 ? (
        <p className="mt-4 text-sm text-muted">No refreshes yet. New ones appear here as they happen, without reloading.</p>
      ) : (
        <ul className="mt-4 divide-y divide-line text-sm">
          {jobs.slice(0, 6).map((j) => (
            <li key={j.job_id} className={`flex flex-wrap items-baseline justify-between gap-2 py-2 ${freshIds.has(j.job_id) ? 'flash' : ''}`}>
              <span>
                <span className="font-medium">{j.dataset}</span> <span className="text-muted">· {j.region} · {j.source}</span>
                {j.error && <span className="block text-xs text-muted">{j.error}</span>}
              </span>
              <span className="flex items-baseline gap-3">
                <span className={`text-xs font-semibold ${STATUS_STYLE[j.status] ?? 'text-muted'}`}>{j.status.toLowerCase()}</span>
                <span className="text-xs text-muted tabular-nums">{timeAgo(j.updated_at ?? j.created_at)}</span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
