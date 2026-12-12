import { createContext, useContext, useEffect, useState, ReactNode } from 'react'
import type { Session, User } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'

export type UserRole = 'citizen' | 'researcher' | 'agency' | 'admin'

// Local fallback auth (works without Supabase) so the app is usable out of the box.
export const ACCOUNTS_UNAVAILABLE =
  'Accounts are not available on this copy of TerraSentinel yet. You can still look around with the demo.'

const VALID_ROLES: UserRole[] = ['citizen', 'researcher', 'agency', 'admin']
const LOCAL_AUTH_KEY = 'ts_local_auth'

type LocalAuth = { email: string; role: UserRole; name: string }

function readLocalAuth(): LocalAuth | null {
  try {
    const raw = localStorage.getItem(LOCAL_AUTH_KEY)
    return raw ? (JSON.parse(raw) as LocalAuth) : null
  } catch {
    return null
  }
}

function writeLocalAuth(v: LocalAuth | null) {
  if (!v) localStorage.removeItem(LOCAL_AUTH_KEY)
  else localStorage.setItem(LOCAL_AUTH_KEY, JSON.stringify(v))
}

// Roles the project team grants live in app_metadata, which users cannot change.
// A role picked at sign-up (user_metadata) is only trusted for citizen or researcher.
function extractRole(user: User | null): UserRole {
  const granted = user?.app_metadata?.role as string | undefined
  if (granted && VALID_ROLES.includes(granted as UserRole)) return granted as UserRole
  const chosen = user?.user_metadata?.role as string | undefined
  return chosen === 'researcher' ? 'researcher' : 'citizen'
}

interface AuthContextValue {
  user: User | null
  session: Session | null
  role: UserRole
  isAuthenticated: boolean
  isDemoMode: boolean
  isLoading: boolean
  login: (email: string, password: string) => Promise<{ error: string | null }>
  register: (email: string, password: string, role?: UserRole) => Promise<{ error: string | null; needsConfirmation?: boolean }>
  logout: () => Promise<void>
  enterDemoMode: (role?: UserRole) => void
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [session, setSession] = useState<Session | null>(null)
  const [localAuth, setLocalAuth] = useState<LocalAuth | null>(() => readLocalAuth())
  const [isDemoMode, setIsDemoMode] = useState<boolean>(
    sessionStorage.getItem('ts_demo_auth') === 'true'
  )
  const [demoRole, setDemoRole] = useState<UserRole>(
    // The demo only offers the two self-service views; ignore anything else left in storage
    sessionStorage.getItem('ts_role') === 'researcher' ? 'researcher' : 'citizen'
  )
  const [isLoading, setIsLoading] = useState<boolean>(Boolean(supabase))

  useEffect(() => {
    if (!supabase) {
      setIsLoading(false)
      return
    }

    let mounted = true
    supabase.auth.getSession().then(({ data }) => {
      if (!mounted) return
      setSession(data.session)
      setUser(data.session?.user ?? null)
      setIsLoading(false)
    })

    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!mounted) return
      setSession(nextSession)
      setUser(nextSession?.user ?? null)
      if (nextSession) {
        setIsDemoMode(false)
        sessionStorage.removeItem('ts_demo_auth')
      }
      setIsLoading(false)
    })

    return () => {
      mounted = false
      listener.subscription.unsubscribe()
    }
  }, [])

  const login = async (email: string, password: string) => {
    if (!supabase) {
      // Local fallback: accept any valid credentials so login works on this copy.
      if (!email.includes('@') || password.length < 4) {
        return { error: 'Enter a valid email and a password (at least 4 characters).' }
      }
      const name = email.split('@')[0].replace(/[._-]+/g, ' ').replace(/\b\w/g, c => c.toUpperCase()) || 'User'
      const auth: LocalAuth = { email, role: demoRole, name }
      writeLocalAuth(auth)
      setLocalAuth(auth)
      setIsDemoMode(false)
      sessionStorage.removeItem('ts_demo_auth')
      return { error: null }
    }
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    return { error: error ? error.message : null }
  }

  const register = async (email: string, password: string, role: UserRole = 'citizen') => {
    if (!supabase) {
      if (!email.includes('@') || password.length < 4) {
        return { error: 'Enter a valid email and a password (at least 4 characters).' }
      }
      const name = email.split('@')[0].replace(/[._-]+/g, ' ').replace(/\b\w/g, c => c.toUpperCase()) || 'User'
      const auth: LocalAuth = { email, role: role === 'researcher' ? 'researcher' : 'citizen', name }
      writeLocalAuth(auth)
      setLocalAuth(auth)
      setIsDemoMode(false)
      sessionStorage.removeItem('ts_demo_auth')
      return { error: null }
    }
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      // The confirmation link returns here (the address must be in Supabase's allowed redirect URLs)
      options: { data: { role }, emailRedirectTo: `${window.location.origin}/login` },
    })
    // With email confirmation on, Supabase creates the account but gives no session until the link is clicked
    return { error: error ? error.message : null, needsConfirmation: !error && !data.session }
  }

  const logout = async () => {
    if (supabase) {
      await supabase.auth.signOut()
    }
    setUser(null)
    setSession(null)
    setLocalAuth(null)
    writeLocalAuth(null)
    setIsDemoMode(false)
    sessionStorage.removeItem('ts_demo_auth')
    sessionStorage.removeItem('ts_role')
  }

  const enterDemoMode = (requested: UserRole = 'citizen') => {
    const r: UserRole = requested === 'researcher' ? 'researcher' : 'citizen'
    sessionStorage.setItem('ts_demo_auth', 'true')
    sessionStorage.setItem('ts_role', r)
    setDemoRole(r)
    setIsDemoMode(true)
  }

  const role: UserRole = user ? extractRole(user) : (localAuth?.role ?? demoRole)
  const isAuthenticated = Boolean(session?.access_token) || isDemoMode || Boolean(localAuth)

  return (
    <AuthContext.Provider
      value={{
        user,
        session,
        role,
        isAuthenticated,
        isDemoMode,
        isLoading,
        login,
        register,
        logout,
        enterDemoMode,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}
