import { Navigate, useLocation } from 'react-router-dom'
import { LoadingState } from './States'
import { useAuth, UserRole } from '../context/AuthContext'

interface ProtectedRouteProps {
  children: React.ReactNode
  allowedRoles?: UserRole[]
}

export function ProtectedRoute({ children, allowedRoles }: ProtectedRouteProps) {
  const { isAuthenticated, isLoading, role } = useAuth()
  const location = useLocation()

  if (isLoading) {
    return (
      <div className="max-w-4xl mx-auto p-6">
        <LoadingState label="Restoring session..." />
      </div>
    )
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />
  }

  if (allowedRoles && !allowedRoles.includes(role)) {
    return (
      <div className="max-w-lg mx-auto p-8 text-center space-y-3">
        <h1 className="text-2xl font-bold">You do not have access to this page</h1>
        <p className="text-sm text-muted">
          Your role (<strong>{role}</strong>) cannot open it. Ask an administrator if you need access.
        </p>
      </div>
    )
  }

  return <>{children}</>
}
