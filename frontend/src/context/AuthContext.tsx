import { createContext, useContext, useState, ReactNode } from 'react'

export type UserRole = 'citizen' | 'researcher' | 'agency' | 'admin'

interface AuthContextValue {
  role: UserRole
  setRole: (r: UserRole) => void
  isAuthenticated: boolean
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const saved = (sessionStorage.getItem('ts_role') as UserRole) || 'citizen'
  const [role, setRoleState] = useState<UserRole>(saved)

  const setRole = (r: UserRole) => {
    sessionStorage.setItem('ts_role', r)
    setRoleState(r)
  }

  return (
    <AuthContext.Provider value={{ role, setRole, isAuthenticated: true }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}
