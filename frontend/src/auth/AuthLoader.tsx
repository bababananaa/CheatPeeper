import AuthLayout from '../components/ui/AuthLayout.tsx'
import Spinner from '../components/ui/Spinner.tsx'

// Shown while GET /users/me restores a session after login or page refresh.
export default function AuthLoader() {
  return (
    <AuthLayout title="CheatPeeper" subtitle="Loading your account">
      <div className="flex justify-center py-6" role="status">
        <Spinner size="lg" tone="turquoise" />
        <span className="sr-only">Loading your account...</span>
      </div>
    </AuthLayout>
  )
}
