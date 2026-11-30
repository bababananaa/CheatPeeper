import { useAuth } from '../auth/AuthContext.tsx'
import { roleLabel } from '../auth/roles.ts'
import Alert from '../components/ui/Alert.tsx'
import AuthLayout from '../components/ui/AuthLayout.tsx'
import PrimaryButton from '../components/ui/PrimaryButton.tsx'

// A real screen will replace each of these as its backend part lands. Until
// then it confirms the role routing worked and gives the user a way out.
export default function PlaceholderPage({
  title,
  subtitle,
  message,
}: {
  title: string
  subtitle: string
  message: string
}) {
  const { session, signOut } = useAuth()

  return (
    <AuthLayout title={title} subtitle={subtitle}>
      <div className="space-y-4">
        {session && (
          <Alert tone="info">
            Signed in as {session.user.email} ({roleLabel(session.user.role)})
          </Alert>
        )}
        <p className="text-center text-[15px] leading-relaxed text-neutral-500">{message}</p>
        <PrimaryButton type="button" onClick={signOut}>
          Sign out
        </PrimaryButton>
      </div>
    </AuthLayout>
  )
}
