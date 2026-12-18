import { Navigate, useLocation } from 'react-router-dom'
import type { ReactNode } from 'react'
import { useAuth } from '../auth/AuthContext.tsx'
import type { RoleType } from '../types/api.ts'

interface ProtectedRouteProps {
  allowedRoles?: RoleType[]
  children: ReactNode
}

export function ProtectedRoute({ allowedRoles, children }: ProtectedRouteProps) {
  const { user, loading, isAuthenticated } = useAuth()
  const location = useLocation()

  if (loading) {
    return (
      <div className="container main-content">
        <div className="card">Checking your session...</div>
      </div>
    )
  }

  if (!isAuthenticated || !user) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    const fallback =
      user.role === 'ADMIN'
        ? '/admin'
        : user.role === 'JOB_PROVIDER'
          ? '/provider'
          : '/applicant'
    return <Navigate to={fallback} replace />
  }

  return <>{children}</>
}
