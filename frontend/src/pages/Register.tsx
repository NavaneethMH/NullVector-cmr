import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Eye, EyeOff } from 'lucide-react'
import { ACCOUNTS_UNAVAILABLE, useAuth, UserRole } from '../context/AuthContext'
import { isSupabaseConfigured } from '../lib/supabase'

export function Register() {
  const { register } = useAuth()
  const navigate = useNavigate()

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [role, setRole] = useState<UserRole>('citizen')
  const [showPw, setShowPw] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState(false)
  const [checkEmail, setCheckEmail] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    if (password.length < 6) {
      setError('Password must be at least 6 characters.')
      return
    }
    setSubmitting(true)
    const res = await register(email.trim(), password, role)
    setSubmitting(false)
    if (res.error) {
      setError(res.error)
    } else if (res.needsConfirmation) {
      setCheckEmail(true)
    } else {
      setSuccess(true)
      setTimeout(() => navigate('/login'), 1500)
    }
  }

  return (
    <main className="min-h-screen bg-paper px-4 py-10 sm:py-16">
      <div className="mx-auto max-w-sm space-y-6">
        <div className="space-y-6">
          <Link to="/" className="font-display text-lg font-bold" style={{ fontStretch: '88%' }}>
            TerraSentinel
          </Link>
          <h1 className="text-3xl font-bold">Create an account</h1>
        </div>

        {!isSupabaseConfigured && (
          <div className="note space-y-1 text-sm">
            <p>{ACCOUNTS_UNAVAILABLE}</p>
            <Link to="/login" className="link font-semibold">Try the demo</Link>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="reg-email" className="label">Email</label>
            <input
              id="reg-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="field"
            />
          </div>

          <div>
            <label htmlFor="reg-password" className="label">Password</label>
            <div className="relative">
              <input
                id="reg-password"
                aria-describedby="reg-password-hint"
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
            <p id="reg-password-hint" className="mt-1 text-xs text-muted">At least 6 characters.</p>
          </div>

          <div>
            <label htmlFor="reg-role" className="label">I am a</label>
            <select
              id="reg-role"
              value={role}
              onChange={(e) => setRole(e.target.value as UserRole)}
              className="field"
            >
              <option value="citizen">Citizen</option>
              <option value="researcher">Researcher</option>
            </select>
            <p className="mt-1 text-xs text-muted">Agency and administrator access is granted by the project team, not chosen here.</p>
          </div>

          {error && (
            <div role="alert" className="space-y-1 border-l-4 border-danger bg-danger/10 px-3 py-2 text-sm text-danger">
              <p>{error}</p>
              {!isSupabaseConfigured && <Link to="/login" className="link font-semibold">Try the demo</Link>}
            </div>
          )}
          {checkEmail && (
            <p role="status" className="text-sm text-accent-dark border-l-4 border-accent bg-accent-soft px-3 py-2">
              Account created. Check your email for a confirmation link, then sign in.
            </p>
          )}
          {success && <p role="status" className="text-sm text-accent-dark border-l-4 border-accent bg-accent-soft px-3 py-2">Account created. Taking you to sign in…</p>}

          <button
            type="submit"
            disabled={submitting}
            className="btn-primary w-full py-2.5"
          >
            {submitting ? 'Creating account…' : 'Create account'}
          </button>
        </form>

        <p className="text-sm text-muted">
          Already have an account?{' '}
          <Link to="/login" className="link">
            Sign in
          </Link>
        </p>
      </div>
    </main>
  )
}
