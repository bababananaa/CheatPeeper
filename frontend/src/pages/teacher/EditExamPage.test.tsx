import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthProvider } from '../../auth/AuthContext.tsx'
import EditExamPage from './EditExamPage.tsx'

const EXAM = {
  id: 7,
  title: 'Midterm',
  starts_at: '2026-12-01T14:00:00Z',
  ends_at: '2026-12-01T15:00:00Z',
  questions: [{ text: '2 + 2?', choices: ['3', '4'], correct_choice: 1 }],
}

function mockFetch() {
  const fakeFetch = vi.fn((url: string, init?: RequestInit) => {
    if (url.endsWith('/users/me')) {
      return Promise.resolve(
        new Response(
          JSON.stringify({ id: 1, username: 'ava', email: 'ava@ufl.edu', role: 'teacher', is_verified: true }),
          { status: 200 },
        ),
      )
    }
    if (url.endsWith('/exams/7') && init?.method === 'PUT') {
      return Promise.resolve(
        new Response(JSON.stringify({ detail: 'Questions are locked because a student has started this exam' }), {
          status: 409,
        }),
      )
    }
    if (url.endsWith('/exams/7')) {
      return Promise.resolve(new Response(JSON.stringify(EXAM), { status: 200 }))
    }
    return Promise.resolve(new Response('{}', { status: 404 }))
  })

  vi.stubGlobal('fetch', fakeFetch)
}

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/teacher/exams/7/edit']}>
      <AuthProvider>
        <Routes>
          <Route path="/teacher/exams/:examId/edit" element={<EditExamPage />} />
        </Routes>
      </AuthProvider>
    </MemoryRouter>,
  )
}

describe('EditExamPage', () => {
  beforeEach(() => sessionStorage.setItem('cheatpeeper.token', 'fake-token'))

  it('locks question editing when a student has started', async () => {
    const user = userEvent.setup()
    mockFetch()
    renderPage()

    await screen.findByDisplayValue('Midterm')
    await user.click(screen.getByRole('button', { name: 'Save changes' }))

    expect(await screen.findByText(/Questions are locked because a student has started/)).toBeInTheDocument()
    expect(screen.getByLabelText('Question 1 text')).toBeDisabled()
  })
})
