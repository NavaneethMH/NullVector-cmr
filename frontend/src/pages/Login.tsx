import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { Eye, EyeOff } from 'lucide-react'
import { useAuth, UserRole } from '../context/AuthContext'
import { isSupabaseConfigured } from '../lib/supabase'

export function Login() {
  const { login, enterDemoMode } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const from = (location.state as { from?: string } | null)?.from || '/overview'

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPw, setShowPw] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [demoRole, setDemoRole] = useState<UserRole>('citizen')

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    if (!email.trim() || !password) {
      setError('Email and password are required.')
      return
    }
    setSubmitting(true)
    const res = await login(email.trim(), password)
    setSubmitting(false)
    if (res.error) {
      setError(res.error)
    } else {
      navigate(from, { replace: true })
    }
  }

  const handleDemo = () => {
    enterDemoMode(demoRole)
    navigate(from, { replace: true })
  }

  return (
    <main className="min-h-screen bg-[#091815] flex items-center justify-center p-4">
      <div className="max-w-md w-full bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 space-y-6">
        <div className="space-y-1">
          <Link to="/" className="text-xs font-semibold text-teal-700 hover:underline">
            ← Back to TerraSentinel
          </Link>
          <h1 className="text-2xl font-bold text-slate-900">Sign in to TerraSentinel</h1>
          <p className="text-xs text-slate-600">
            Access environmental modules, TerraScan, and intervention optimisation.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="login-email" className="block text-xs font-semibold text-slate-700 mb-1">
              Email
            </label>
            <input
              id="login-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
              placeholder="you@example.org"
            />
          </div>

          <div>
            <label htmlFor="login-password" className="block text-xs font-semibold text-slate-700 mb-1">
              Password
            </label>
            <div className="relative">
              <input
                id="login-password"
                type={showPw ? 'text' : 'password'}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full border border-slate-300 rounded-lg px-3 py-2 pr-10 text-sm"
              />
              <button
                type="button"
                aria-label={showPw ? 'Hide password' : 'Show password'}
                onClick={() => setShowPw(!showPw)}
                className="absolute right-2.5 top-2 text-slate-500 hover:text-slate-800"
              >
                {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {error && <p role="alert" className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-2.5">{error}</p>}

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 rounded-lg text-sm font-semibold bg-teal-700 hover:bg-teal-800 text-white disabled:opacity-60"
          >
            {submitting ? 'Signing in...' : 'Sign In'}
          </button>
        </form>

        {!isSupabaseConfigured && (
          <div className="pt-4 border-t border-slate-200 space-y-2.5">
            <div className="text-xs font-semibold text-amber-900 bg-amber-50 border border-amber-200 rounded-lg p-2.5">
              Supabase credentials not configured. You may enter explicit Local Demo Mode below:
            </div>
            <div className="flex items-center gap-2">
              <select
                aria-label="Demo role"
                value={demoRole}
                onChange={(e) => setDemoRole(e.target.value as UserRole)}
                className="border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs bg-white flex-1"
              >
                <option value="citizen">Citizen (Demo)</option>
                <option value="researcher">Researcher (Demo)</option>
                <option value="agency">Environmental Agency (Demo)</option>
                <option value="admin">Administrator (Demo)</option>
              </select>
              <button
                type="button"
                onClick={handleDemo}
                className="px-3 py-1.5 rounded-lg text-xs font-semibold border border-teal-700 text-teal-800 hover:bg-teal-50"
              >
                Enter Demo Mode
              </button>
            </div>
          </div>
        )}

        <p className="text-xs text-center text-slate-600">
          Need an account?{' '}
          <Link to="/register" className="font-semibold text-teal-700 hover:underline">
            Register
          </Link>
        </p>
      </div>
    </main>
  )
}
