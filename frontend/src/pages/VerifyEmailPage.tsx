// The verification code screen. It accepts an email from signup state, but the
// field stays editable so a bookmarked or refreshed /verify-email link works.
import { useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { resendCode, verifyEmail } from '../api/auth.ts'
import Alert from '../components/ui/Alert.tsx'
import AuthLayout from '../components/ui/AuthLayout.tsx'
import LinkButton from '../components/ui/LinkButton.tsx'
import PrimaryButton from '../components/ui/PrimaryButton.tsx'
import TextField from '../components/ui/TextField.tsx'

const UF_EMAIL_PATTERN = /^[^\s@]+@ufl\.edu$/
const CODE_PATTERN = /^\d{6}$/

type VerifyLocationState = { email?: string } | null

function validateForm(email: string, code: string): string | null {
  if (!email) return 'Please enter your email.'
  if (!UF_EMAIL_PATTERN.test(email)) return 'Please use your @ufl.edu email.'
  if (!code) return 'Please enter your verification code.'
  if (!CODE_PATTERN.test(code)) return 'The code must be 6 digits.'
  return null
}

export default function VerifyEmailPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const initialEmail = (location.state as VerifyLocationState)?.email ?? ''

  const [email, setEmail] = useState(initialEmail)
  const [code, setCode] = useState('')
  const [isVerifying, setIsVerifying] = useState(false)
  const [isResending, setIsResending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    setNotice(null)

    const cleanEmail = email.trim().toLowerCase()
    const problem = validateForm(cleanEmail, code)
    if (problem) {
      setError(problem)
      return
    }

    setIsVerifying(true)
    try {
      await verifyEmail({ email: cleanEmail, code })
      navigate('/login', { state: { verifiedEmail: cleanEmail } })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Please try again.')
    } finally {
      setIsVerifying(false)
    }
  }

  async function handleResend() {
    setError(null)
    setNotice(null)

    const cleanEmail = email.trim().toLowerCase()
    if (!UF_EMAIL_PATTERN.test(cleanEmail)) {
      setError('Please enter your @ufl.edu email first.')
      return
    }

    setIsResending(true)
    try {
      await resendCode(cleanEmail)
      setNotice('If that account exists and isn’t verified, a new code was sent.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Please try again.')
    } finally {
      setIsResending(false)
    }
  }

  return (
    <AuthLayout title="Check your email" subtitle="Enter the 6-digit code we sent">
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <TextField
          id="verify-email"
          label="Email"
          type="email"
          autoComplete="email"
          placeholder="albert@ufl.edu"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
        />

        <TextField
          id="verification-code"
          label="Verification code"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          placeholder="000000"
          value={code}
          onChange={(event) => setCode(event.target.value.replace(/\D/g, ''))}
          className="text-center text-[24px] tracking-[0.4em]"
        />

        {error && <Alert role="alert">{error}</Alert>}
        {notice && <Alert tone="success">{notice}</Alert>}

        <div className="space-y-3">
          <PrimaryButton type="submit" loading={isVerifying} loadingText="Verifying…">
            Verify email
          </PrimaryButton>
          <p className="text-center text-[13px]">
            <LinkButton onClick={handleResend} disabled={isResending} className="text-[13px]">
              {isResending ? 'Sending code…' : 'Resend code'}
            </LinkButton>
          </p>
        </div>
      </form>

      <p className="mt-8 text-center text-[15px] text-neutral-500">
        <Link to="/login" className="font-semibold text-turquoise-700 hover:opacity-70">
          Back to sign in
        </Link>
      </p>
    </AuthLayout>
  )
}
