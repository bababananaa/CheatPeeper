// The login screen: sign in, then let the auth provider work out whether the
// user belongs on a teacher or student screen (via GET /users/me).
import { useState, type FormEvent } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext.tsx'
import { homePath } from '../auth/roles.ts'
import Alert from '../components/ui/Alert.tsx'
import AuthLayout from '../components/ui/AuthLayout.tsx'
import LinkButton from '../components/ui/LinkButton.tsx'
import PrimaryButton from '../components/ui/PrimaryButton.tsx'
import TextField from '../components/ui/TextField.tsx'

// Only UF emails can sign up (see require_ufl in backend/schemas.py), so we
// catch anything else right away instead of asking the backend.
const UF_EMAIL_PATTERN = /^[^\s@]+@ufl\.edu$/

type LoginLocationState = { verifiedEmail?: string } | null

// Checks what the user typed before we contact the backend.
function validateForm(email: string, password: string): string | null {
  if (!email) return 'Please enter your email.'
  if (!UF_EMAIL_PATTERN.test(email)) return 'Please use your @ufl.edu email.'
  if (!password) return 'Please enter your password.'
  return null
}

export default function LoginPage() {
  const { session, signIn } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()

  const verifiedEmail = (location.state as LoginLocationState)?.verifiedEmail

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(
    verifiedEmail ? 'Email verified. Sign in to continue.' : null,
  )

  if (session) {
    return <Navigate to={homePath(session.user.role)} replace />
  }

  // Runs when the form is submitted (clicking "Sign In" or pressing Enter).
  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    setNotice(null)

    // Emails aren't case-sensitive, and the backend stores them lowercase too.
    const cleanEmail = email.trim().toLowerCase()

    const problem = validateForm(cleanEmail, password)
    if (problem) {
      setError(problem)
      return
    }

    setIsLoading(true)
    try {
      const nextSession = await signIn(cleanEmail, password)
      navigate(homePath(nextSession.user.role), { replace: true })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Please try again.')
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <AuthLayout title="CheatPeeper" subtitle="Sign in with your UF email">
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <TextField
          id="email"
          label="Email"
          type="email"
          autoComplete="email"
          placeholder="albert@ufl.edu"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
        />

        <TextField
          id="password"
          label="Password"
          labelAction={
            <LinkButton
              className="text-[13px]"
              onClick={() => setError('Password reset is not available yet.')}
            >
              Forgot password?
            </LinkButton>
          }
          type={showPassword ? 'text' : 'password'}
          autoComplete="current-password"
          placeholder="Enter your password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          trailing={
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              className="absolute inset-y-0 right-0 px-4 text-[15px] font-medium text-turquoise-700 hover:opacity-70"
            >
              {showPassword ? 'Hide' : 'Show'}
            </button>
          }
        />

        {error && <Alert role="alert">{error}</Alert>}
        {notice && (
          <Alert tone="success" className="flex items-center gap-2">
            <CheckIcon />
            {notice}
          </Alert>
        )}

        <PrimaryButton type="submit" loading={isLoading} loadingText="Signing in…">
          Sign In
        </PrimaryButton>
      </form>

      <p className="mt-8 text-center text-[15px] text-neutral-500">
        Don&apos;t have an account?{' '}
        <Link to="/signup" className="font-semibold text-turquoise-700 hover:opacity-70">
          Create one
        </Link>
      </p>
    </AuthLayout>
  )
}

// A check mark inside a circle, shown after email verification.
function CheckIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 20 20" fill="currentColor" className="size-5 shrink-0">
      <path
        fillRule="evenodd"
        d="M10 18a8 8 0 1 0 0-16 8 8 0 0 0 0 16Zm3.857-9.809a.75.75 0 0 0-1.214-.882l-3.483 4.79-1.88-1.88a.75.75 0 1 0-1.06 1.061l2.5 2.5a.75.75 0 0 0 1.137-.089l4-5.5Z"
        clipRule="evenodd"
      />
    </svg>
  )
}
