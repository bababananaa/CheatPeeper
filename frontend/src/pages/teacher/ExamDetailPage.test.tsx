import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthProvider } from '../../auth/AuthContext.tsx'
import ExamDetailPage from './ExamDetailPage.tsx'

const EXAM = {
  id: 7,
  title: 'Midterm',
  starts_at: '2026-12-01T14:00:00Z',
  ends_at: '2026-12-01T15:00:00Z',
  questions: [{ text: '2 + 2?', choices: ['3', '4'], correct_choice: 1 }],
}

function mockFetch() {
  let students: object[] = []

  const fakeFetch = vi.fn((url: string, init?: RequestInit) => {
    if (url.endsWith('/users/me')) {
      return Promise.resolve(
        new Response(
          JSON.stringify({ id: 1, username: 'ava', email: 'ava@ufl.edu', role: 'teacher', is_verified: true }),
          { status: 200 },
        ),
      )
    }
    if (url.endsWith('/exams/7/students') && init?.method === 'POST') {
      const { email } = JSON.parse(String(init.body)) as { email: string }
      const student = { id: 2, username: 'sam', email }
      students = [...students, student]
      return Promise.resolve(new Response(JSON.stringify(student), { status: 201 }))
    }
    if (url.endsWith('/exams/7/students')) {
      return Promise.resolve(new Response(JSON.stringify(students), { status: 200 }))
    }
    if (url.endsWith('/exams/7')) {
      return Promise.resolve(new Response(JSON.stringify(EXAM), { status: 200 }))
    }
    return Promise.resolve(new Response('{}', { status: 404 }))
  })

  vi.stubGlobal('fetch', fakeFetch)
  return fakeFetch
}

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/teacher/exams/7']}>
      <AuthProvider>
        <Routes>
          <Route path="/teacher/exams/:examId" element={<ExamDetailPage />} />
        </Routes>
      </AuthProvider>
    </MemoryRouter>,
  )
}

describe('ExamDetailPage', () => {
  beforeEach(() => sessionStorage.setItem('cheatpeeper.token', 'fake-token'))

  it('shows the exam and assigns a verified student', async () => {
    const user = userEvent.setup()
    const fakeFetch = mockFetch()
    renderPage()

    expect(await screen.findByText('Midterm')).toBeInTheDocument()
    await user.type(screen.getByLabelText('Student email'), 'sam@ufl.edu')
    await user.click(screen.getByRole('button', { name: 'Assign student' }))

    expect(await screen.findByText('sam@ufl.edu is now assigned.')).toBeInTheDocument()
    expect(screen.getByText('sam')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /remove/i })).not.toBeInTheDocument()

    const postCall = fakeFetch.mock.calls.find(([_url, init]) => init?.method === 'POST')
    expect(JSON.parse(String(postCall?.[1]?.body))).toEqual({ email: 'sam@ufl.edu' })
  })
})
