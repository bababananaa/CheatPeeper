import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import SignupPage from './SignupPage.tsx'

function mockSignup(status: number) {
  const fakeFetch = vi.fn((_url: string, _init?: RequestInit) =>
    Promise.resolve(
      new Response(
        JSON.stringify({ id: 1, username: 'albert', email: 'albert@ufl.edu', role: 'student', is_verified: false }),
        { status },
      ),
    ),
  )
  vi.stubGlobal('fetch', fakeFetch)
  return fakeFetch
}

function renderSignup() {
  return render(
    <MemoryRouter initialEntries={['/signup']}>
      <Routes>
        <Route path="/signup" element={<SignupPage />} />
        <Route path="/verify-email" element={<p>Verification screen</p>} />
      </Routes>
    </MemoryRouter>,
  )
}

async function fillForm(password = 'password123', confirmation = 'password123') {
  const user = userEvent.setup()
  await user.type(screen.getByLabelText('Username'), 'albert')
  await user.type(screen.getByLabelText('Email'), 'Albert@UFL.edu')
  await user.type(screen.getByLabelText('Password'), password)
  await user.type(screen.getByLabelText('Confirm password'), confirmation)
  await user.click(screen.getByRole('button', { name: 'Create account' }))
}

describe('SignupPage', () => {
  it('creates a student and sends the lowercased email to verification', async () => {
    const fakeFetch = mockSignup(201)
    renderSignup()

    await fillForm()

    expect(await screen.findByText('Verification screen')).toBeInTheDocument()
    const [url, options] = fakeFetch.mock.calls[0]
    expect(url).toMatch(/\/users$/)
    expect(options?.method).toBe('POST')
    expect(JSON.parse(String(options?.body))).toEqual({
      username: 'albert',
      email: 'albert@ufl.edu',
      password: 'password123',
    })
  })

  it('rejects non-UF emails without contacting the backend', async () => {
    const fakeFetch = mockSignup(201)
    renderSignup()
    const user = userEvent.setup()

    await user.type(screen.getByLabelText('Username'), 'albert')
    await user.type(screen.getByLabelText('Email'), 'albert@gmail.com')
    await user.type(screen.getByLabelText('Password'), 'password123')
    await user.type(screen.getByLabelText('Confirm password'), 'password123')
    await user.click(screen.getByRole('button', { name: 'Create account' }))

    expect(screen.getByRole('alert')).toHaveTextContent('Please use your @ufl.edu email.')
    expect(fakeFetch).not.toHaveBeenCalled()
  })

  it('requires the two passwords to match', async () => {
    const fakeFetch = mockSignup(201)
    renderSignup()

    await fillForm('password123', 'somethingelse')

    expect(screen.getByRole('alert')).toHaveTextContent('Passwords do not match.')
    expect(fakeFetch).not.toHaveBeenCalled()
  })

  it('shows a friendly message for duplicate accounts', async () => {
    mockSignup(409)
    renderSignup()

    await fillForm()

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'An account with that username or email already exists.',
    )
  })
})
