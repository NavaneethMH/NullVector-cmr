import { useEffect, useState } from 'react'

const API_BASE = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000'

export default function App() {
  const [status, setStatus] = useState<string>('Checking backend...')

  useEffect(() => {
    fetch(`${API_BASE}/api/health`)
      .then((res) => res.json())
      .then((data) => setStatus(`Backend ${data.status} (v${data.version})`))
      .catch(() => setStatus('Backend unreachable'))
  }, [])

  return (
    <main className="min-h-screen flex flex-col items-center justify-center p-6 bg-slate-50">
      <div className="max-w-lg w-full bg-white rounded-xl shadow-sm border border-slate-200 p-8 text-center">
        <h1 className="text-2xl font-bold text-teal-800">TerraSentinel</h1>
        <p className="mt-2 text-sm text-slate-600">
          AI-Powered Environmental Risk Intelligence and Intervention Optimisation Platform
        </p>
        <div className="mt-6 inline-flex items-center px-3 py-1.5 rounded-full text-xs font-medium bg-teal-50 text-teal-800 border border-teal-200">
          {status}
        </div>
      </div>
    </main>
  )
}
