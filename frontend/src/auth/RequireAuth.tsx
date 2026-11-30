import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import AuthLoader from './AuthLoader.tsx'
import { useAuth } from './AuthContext.tsx'
import { homePath } from './roles.ts'

// Wraps pages that need a signed-in user. Passing role also keeps students out
// of teacher screens and teachers out of student screens.
export default function RequireAuth({ children, role }: { children: ReactNode; role?: string }) {
  const { session, isReady } = useAuth()
  const location = useLocation()

  if (!isReady) return <AuthLoader />

  if (!session) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />
  }

  if (role && session.user.role !== role) {
    return <Navigate to={homePath(session.user.role)} replace />
  }

  return <>{children}</>
}
