import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { Eye, EyeOff } from 'lucide-react'
import { useAuth, UserRole } from '../context/AuthContext'
import { isSupabaseConfigured } from '../lib/supabase'

export function Login() {
  const { login, enterDemoMode } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const from = (location.state as { from?: string } | null)?.from || '/explore'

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
    <main className="min-h-screen bg-paper px-4 py-10 sm:py-16">
      <div className="mx-auto max-w-sm space-y-6">
        <div className="space-y-6">
          <Link to="/" className="font-display text-lg font-bold" style={{ fontStretch: '88%' }}>
            TerraSentinel
          </Link>
          <h1 className="text-3xl font-bold">Sign in</h1>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="login-email" className="label">
              Email
            </label>
            <input
              id="login-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="field"
              placeholder="you@example.org"
            />
          </div>

          <div>
            <label htmlFor="login-password" className="label">
              Password
            </label>
            <div className="relative">
              <input
                id="login-password"
                type={showPw ? 'text' : 'password'}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="field pr-10"
              />
              <button
                type="button"
                aria-label={showPw ? 'Hide password' : 'Show password'}
                onClick={() => setShowPw(!showPw)}
                className="absolute right-2.5 top-2.5 text-muted hover:text-ink"
              >
                {showPw ? <EyeOff className="w-4 h-4" aria-hidden="true" /> : <Eye className="w-4 h-4" aria-hidden="true" />}
              </button>
            </div>
          </div>

          {error && <p role="alert" className="text-sm text-danger border-l-4 border-danger bg-danger/10 px-3 py-2">{error}</p>}

          <button
            type="submit"
            disabled={submitting}
            className="btn-primary w-full py-2.5"
          >
            {submitting ? 'Signing in…' : 'Sign in'}
          </button>
        </form>

        {/* The demo stays available with accounts on, so anyone can look around without signing up */}
        {(
          <div className="pt-6 border-t border-line space-y-3">
            <div>
              <h2 className="text-lg font-bold">Try the demo instead</h2>
              <p className="text-sm text-muted">
                {isSupabaseConfigured
                  ? 'Look around without an account. The demo cannot save anything.'
                  : 'Cloud accounts are not configured on this copy, but local sign-in works. You can also look around as a demo user.'}
              </p>
            </div>
            <div>
              <label htmlFor="demo-role" className="label">View as</label>
              <div className="flex gap-2">
                <select
                  id="demo-role"
                  value={demoRole}
                  onChange={(e) => setDemoRole(e.target.value as UserRole)}
                  className="field flex-1"
                >
                  <option value="citizen">Citizen</option>
                  <option value="researcher">Researcher</option>
                </select>
                <button type="button" onClick={handleDemo} className="btn-secondary">
                  Open demo
                </button>
              </div>
            </div>
          </div>
        )}

        <p className="text-sm text-muted">
          No account yet?{' '}
          <Link to="/register" className="link">
            Create one
          </Link>
        </p>
      </div>
    </main>
  )
}
