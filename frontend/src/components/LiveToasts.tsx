import { useEffect } from 'react'
import { CheckCircle2, X, XCircle } from 'lucide-react'
import { LiveEvent, useLiveFeed } from '../context/LiveFeedContext'

function Toast({ ev, dismiss }: { ev: LiveEvent; dismiss: (id: number) => void }) {
  const onClose = () => dismiss(ev.id)
  // Closes by itself after 6 seconds; the activity list keeps a copy
  useEffect(() => {
    const t = window.setTimeout(() => dismiss(ev.id), 6000)
    return () => window.clearTimeout(t)
  }, [ev.id, dismiss])

  const ok = ev.job.status === 'COMPLETED'
  return (
    <div className="toast-in pointer-events-auto flex w-80 items-start gap-3 rounded-md border border-line bg-white p-3 shadow-lg">
      {ok ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-land" aria-hidden /> : <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#A61B1B]" aria-hidden />}
      <div className="min-w-0 flex-1 text-sm">
        <div className="font-semibold">{ok ? 'Data refresh finished' : 'Data refresh failed'}</div>
        <div className="truncate text-muted">
          {ev.job.dataset} for {ev.job.region}
          {ev.job.error ? `. ${ev.job.error}` : ''}
        </div>
      </div>
      <button type="button" onClick={onClose} className="rounded p-0.5 text-muted hover:bg-paper hover:text-ink" aria-label="Close notice">
        <X className="h-4 w-4" />
      </button>
    </div>
  )
}

// Bottom-right notices for live job updates. Announced politely to screen readers.
export function LiveToasts() {
  const { toasts, dismissToast } = useLiveFeed()
  return (
    <div aria-live="polite" className="pointer-events-none fixed bottom-4 right-4 z-[1050] flex flex-col gap-2">
      {toasts.map((t) => (
        <Toast key={t.id} ev={t} dismiss={dismissToast} />
      ))}
    </div>
  )
}
