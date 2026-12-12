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
        <h1 className="text-2xl font-bold">This page is for researchers</h1>
        <p className="text-sm text-muted">
          You are signed in as a <strong>{role}</strong>. Budget planning is available to researchers, agencies and
          administrators.
        </p>
      </div>
    )
  }

  return <>{children}</>
}
