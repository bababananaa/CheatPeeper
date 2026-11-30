// Signup creates student accounts only. After a successful request we send the
// user to the verification screen with their email already filled in.
import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { signup } from '../api/auth.ts'
import Alert from '../components/ui/Alert.tsx'
import AuthLayout from '../components/ui/AuthLayout.tsx'
import PrimaryButton from '../components/ui/PrimaryButton.tsx'
import TextField from '../components/ui/TextField.tsx'

const UF_EMAIL_PATTERN = /^[^\s@]+@ufl\.edu$/
const USERNAME_PATTERN = /^[A-Za-z0-9_.-]+$/

function validateForm(username: string, email: string, password: string, confirmation: string): string | null {
  if (!username) return 'Please enter a username.'
  if (username.length < 3 || username.length > 50 || !USERNAME_PATTERN.test(username)) {
    return 'Use 3–50 letters, numbers, _, ., or -.'
  }
  if (!email) return 'Please enter your email.'
  if (!UF_EMAIL_PATTERN.test(email)) return 'Please use your @ufl.edu email.'
  if (!password) return 'Please enter a password.'
  if (password.length < 8) return 'Use at least 8 characters.'
  if (!confirmation) return 'Please confirm your password.'
  if (password !== confirmation) return 'Passwords do not match.'
  return null
}

export default function SignupPage() {
  const navigate = useNavigate()

  const [username, setUsername] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [showPasswords, setShowPasswords] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)

    const cleanEmail = email.trim().toLowerCase()
    const problem = validateForm(username.trim(), cleanEmail, password, confirmation)
    if (problem) {
      setError(problem)
      return
    }

    setIsLoading(true)
    try {
      await signup({ username: username.trim(), email: cleanEmail, password })
      navigate('/verify-email', { state: { email: cleanEmail } })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Please try again.')
    } finally {
      setIsLoading(false)
    }
  }

  function passwordToggle(name: string) {
    return (
      <button
        type="button"
        onClick={() => setShowPasswords(!showPasswords)}
        aria-label={`${showPasswords ? 'Hide' : 'Show'} ${name}`}
        className="absolute inset-y-0 right-0 px-4 text-[15px] font-medium text-turquoise-700 hover:opacity-70"
      >
        {showPasswords ? 'Hide' : 'Show'}
      </button>
    )
  }

  return (
    <AuthLayout title="Create account" subtitle="Sign up with your UF email">
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <TextField
          id="username"
          label="Username"
          autoComplete="username"
          placeholder="albert"
          value={username}
          onChange={(event) => setUsername(event.target.value)}
        />

        <TextField
          id="signup-email"
          label="Email"
          type="email"
          autoComplete="email"
          placeholder="albert@ufl.edu"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
        />

        <TextField
          id="signup-password"
          label="Password"
          type={showPasswords ? 'text' : 'password'}
          autoComplete="new-password"
          placeholder="At least 8 characters"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          trailing={passwordToggle('password')}
        />

        <TextField
          id="confirm-password"
          label="Confirm password"
          type={showPasswords ? 'text' : 'password'}
          autoComplete="new-password"
          placeholder="Enter your password again"
          value={confirmation}
          onChange={(event) => setConfirmation(event.target.value)}
          trailing={passwordToggle('confirm password')}
        />

        {error && <Alert role="alert">{error}</Alert>}

        <PrimaryButton type="submit" loading={isLoading} loadingText="Creating account…">
          Create account
        </PrimaryButton>
      </form>

      <p className="mt-8 text-center text-[15px] text-neutral-500">
        Already have an account?{' '}
        <Link to="/login" className="font-semibold text-turquoise-700 hover:opacity-70">
          Sign in
        </Link>
      </p>
    </AuthLayout>
  )
}
