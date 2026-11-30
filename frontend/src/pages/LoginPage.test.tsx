// Tests for the login page. Run them with: npm test
//
// These tests never talk to the real backend. They replace fetch() with a fake
// that answers /auth/login and /users/me, then check where the user lands.
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthProvider } from '../auth/AuthContext.tsx'
import LoginPage from './LoginPage.tsx'

type MockOptions = { loginStatus?: number; role?: string }

function mockFetch(options: MockOptions = {}) {
  const fakeFetch = vi.fn((url: string, _init?: RequestInit) => {
    if (url.endsWith('/auth/login')) {
      return Promise.resolve(
        new Response(
          JSON.stringify({ access_token: 'fake-token', token_type: 'bearer' }),
          { status: options.loginStatus ?? 200 },
        ),
      )
    }

    if (url.endsWith('/users/me')) {
      return Promise.resolve(
        new Response(
          JSON.stringify({
            id: 1,
            username: 'albert',
            email: 'albert@ufl.edu',
            role: options.role ?? 'student',
            is_verified: true,
          }),
          { status: 200 },
        ),
      )
    }

    return Promise.resolve(new Response('{}', { status: 404 }))
  })

  vi.stubGlobal('fetch', fakeFetch)
  return fakeFetch
}

function renderLogin(initialEntry: string | { pathname: string; state: object } = '/login') {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <AuthProvider>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/student" element={<p>Student home</p>} />
          <Route path="/teacher" element={<p>Teacher home</p>} />
        </Routes>
      </AuthProvider>
    </MemoryRouter>,
  )
}

async function signIn(email = 'Albert@ufl.edu', password = 'password123') {
  const user = userEvent.setup()
  await user.type(screen.getByLabelText('Email'), email)
  await user.type(screen.getByLabelText('Password'), password)
  await user.click(screen.getByRole('button', { name: 'Sign In' }))
}

describe('LoginPage', () => {
  beforeEach(() => sessionStorage.clear())

  it('sends the login request, loads the user, and opens the student screen', async () => {
    const fakeFetch = mockFetch()
    renderLogin()

    await signIn()

    expect(await screen.findByText('Student home')).toBeInTheDocument()

    const [loginUrl, loginOptions] = fakeFetch.mock.calls[0]
    expect(loginUrl).toMatch(/\/auth\/login$/)
    expect(loginOptions?.method).toBe('POST')
    expect((loginOptions?.body as URLSearchParams).toString()).toBe(
      'username=albert%40ufl.edu&password=password123',
    )
    expect(fakeFetch.mock.calls[1][0]).toMatch(/\/users\/me$/)
    expect(sessionStorage.getItem('cheatpeeper.token')).toBe('fake-token')
  })

  it('opens the teacher screen when the user role is teacher', async () => {
    mockFetch({ role: 'teacher' })
    renderLogin()

    await signIn()

    expect(await screen.findByText('Teacher home')).toBeInTheDocument()
  })

  it('rejects emails that are not @ufl.edu without contacting the backend', async () => {
    const fakeFetch = mockFetch()
    renderLogin()

    await signIn('albert@gmail.com', 'password123')

    expect(screen.getByRole('alert')).toHaveTextContent('Please use your @ufl.edu email.')
    expect(fakeFetch).not.toHaveBeenCalled()
  })

  it('shows an error when the email or password is wrong (401)', async () => {
    mockFetch({ loginStatus: 401 })
    renderLogin()

    await signIn('albert@ufl.edu', 'wrong-password')

    expect(await screen.findByRole('alert')).toHaveTextContent('Incorrect email or password.')
  })

  it('asks the user to verify their email when the account is not verified (403)', async () => {
    mockFetch({ loginStatus: 403 })
    renderLogin()

    await signIn('albert@ufl.edu', 'password123')

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Please verify your email before signing in.',
    )
  })

  it('shows a message when the server cannot be reached', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')))
    renderLogin()

    await signIn('albert@ufl.edu', 'password123')

    expect(await screen.findByRole('alert')).toHaveTextContent("Can't reach the server.")
  })

  it('shows and hides the password', async () => {
    const user = userEvent.setup()
    mockFetch()
    renderLogin()
    const passwordBox = screen.getByLabelText('Password')

    expect(passwordBox).toHaveAttribute('type', 'password')

    await user.click(screen.getByRole('button', { name: 'Show password' }))
    expect(passwordBox).toHaveAttribute('type', 'text')

    await user.click(screen.getByRole('button', { name: 'Hide password' }))
    expect(passwordBox).toHaveAttribute('type', 'password')
  })

  it('shows a confirmation after the email was verified', () => {
    renderLogin({ pathname: '/login', state: { verifiedEmail: 'albert@ufl.edu' } })

    expect(screen.getByRole('status')).toHaveTextContent('Email verified. Sign in to continue.')
  })
})
