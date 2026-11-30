import { Navigate } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext.tsx'
import AuthLoader from '../auth/AuthLoader.tsx'
import { homePath } from '../auth/roles.ts'

// Sends a signed-in user straight to their role's home page. This is what the
// "call GET /users/me after login and check role" rule looks like in the UI.
export default function HomeRedirect() {
  const { session, isReady } = useAuth()

  if (!isReady) return <AuthLoader />
  if (!session) return <Navigate to="/login" replace />

  return <Navigate to={homePath(session.user.role)} replace />
}
