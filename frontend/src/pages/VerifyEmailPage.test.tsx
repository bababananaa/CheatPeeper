import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import VerifyEmailPage from './VerifyEmailPage.tsx'

function mockFetch({ verifyStatus = 200 }: { verifyStatus?: number } = {}) {
  const fakeFetch = vi.fn((url: string, _init?: RequestInit) => {
    if (url.endsWith('/auth/verify-email')) {
      return Promise.resolve(new Response(JSON.stringify({ detail: 'Email verified' }), { status: verifyStatus }))
    }
    if (url.endsWith('/auth/resend-code')) {
      return Promise.resolve(new Response(JSON.stringify({ detail: 'A new code was sent' }), { status: 200 }))
    }
    return Promise.resolve(new Response('{}', { status: 404 }))
  })

  vi.stubGlobal('fetch', fakeFetch)
  return fakeFetch
}

function renderVerify() {
  return render(
    <MemoryRouter
      initialEntries={[{ pathname: '/verify-email', state: { email: 'albert@ufl.edu' } }]}
    >
      <Routes>
        <Route path="/verify-email" element={<VerifyEmailPage />} />
        <Route path="/login" element={<p>Login screen</p>} />
      </Routes>
    </MemoryRouter>,
  )
}

describe('VerifyEmailPage', () => {
  it('verifies the code and returns to login with the verified email', async () => {
    const user = userEvent.setup()
    const fakeFetch = mockFetch()
    renderVerify()

    await user.type(screen.getByLabelText('Verification code'), '123456')
    await user.click(screen.getByRole('button', { name: 'Verify email' }))

    expect(await screen.findByText('Login screen')).toBeInTheDocument()
    const [url, options] = fakeFetch.mock.calls[0]
    expect(url).toMatch(/\/auth\/verify-email$/)
    expect(JSON.parse(String(options?.body))).toEqual({ email: 'albert@ufl.edu', code: '123456' })
  })

  it('requires a 6-digit code without contacting the backend', async () => {
    const user = userEvent.setup()
    const fakeFetch = mockFetch()
    renderVerify()

    await user.type(screen.getByLabelText('Verification code'), '12')
    await user.click(screen.getByRole('button', { name: 'Verify email' }))

    expect(screen.getByRole('alert')).toHaveTextContent('The code must be 6 digits.')
    expect(fakeFetch).not.toHaveBeenCalled()
  })

  it('shows an error for an invalid or expired code', async () => {
    const user = userEvent.setup()
    mockFetch({ verifyStatus: 400 })
    renderVerify()

    await user.type(screen.getByLabelText('Verification code'), '123456')
    await user.click(screen.getByRole('button', { name: 'Verify email' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid or expired code.')
  })

  it('resends a code using the email from signup', async () => {
    const user = userEvent.setup()
    const fakeFetch = mockFetch()
    renderVerify()

    await user.click(screen.getByRole('button', { name: 'Resend code' }))

    expect(await screen.findByRole('status')).toHaveTextContent(
      'If that account exists and isn’t verified, a new code was sent.',
    )
    expect(fakeFetch.mock.calls[0][0]).toMatch(/\/auth\/resend-code$/)
    expect(JSON.parse(String(fakeFetch.mock.calls[0][1]?.body))).toEqual({ email: 'albert@ufl.edu' })
  })
})
