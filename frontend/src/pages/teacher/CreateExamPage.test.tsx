import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthProvider } from '../../auth/AuthContext.tsx'
import CreateExamPage from './CreateExamPage.tsx'

function mockFetch() {
  const fakeFetch = vi.fn((url: string, _init?: RequestInit) => {
    if (url.endsWith('/users/me')) {
      return Promise.resolve(
        new Response(
          JSON.stringify({ id: 1, username: 'ava', email: 'ava@ufl.edu', role: 'teacher', is_verified: true }),
          { status: 200 },
        ),
      )
    }
    if (url.endsWith('/exams')) {
      return Promise.resolve(
        new Response(
          JSON.stringify({
            id: 7,
            title: 'Midterm',
            starts_at: '2026-12-01T14:00:00Z',
            ends_at: '2026-12-01T15:00:00Z',
            questions: [],
          }),
          { status: 201 },
        ),
      )
    }
    return Promise.resolve(new Response('{}', { status: 404 }))
  })

  vi.stubGlobal('fetch', fakeFetch)
  return fakeFetch
}

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/teacher/exams/new']}>
      <AuthProvider>
        <Routes>
          <Route path="/teacher/exams/new" element={<CreateExamPage />} />
          <Route path="/teacher/exams/7" element={<p>Exam detail</p>} />
        </Routes>
      </AuthProvider>
    </MemoryRouter>,
  )
}

describe('CreateExamPage', () => {
  beforeEach(() => sessionStorage.setItem('cheatpeeper.token', 'fake-token'))

  it('creates an exam with the selected correct answer', async () => {
    const user = userEvent.setup()
    const fakeFetch = mockFetch()
    renderPage()

    fireEvent.change(await screen.findByLabelText('Title'), { target: { value: 'Midterm' } })
    fireEvent.change(screen.getByLabelText('Starts at'), { target: { value: '2026-12-01T09:00' } })
    fireEvent.change(screen.getByLabelText('Ends at'), { target: { value: '2026-12-01T10:00' } })
    fireEvent.change(screen.getByLabelText('Question 1 text'), { target: { value: '2 + 2?' } })
    fireEvent.change(screen.getByLabelText('Choice 1 for question 1'), { target: { value: '3' } })
    fireEvent.change(screen.getByLabelText('Choice 2 for question 1'), { target: { value: '4' } })
    await user.click(screen.getByRole('radio', { name: 'Correct answer 2 for question 1' }))
    await user.click(screen.getByRole('button', { name: 'Create exam' }))

    expect(await screen.findByText('Exam detail')).toBeInTheDocument()

    const postCall = fakeFetch.mock.calls.find(([_url, init]) => init?.method === 'POST')
    const body = JSON.parse(String(postCall?.[1]?.body))
    expect(body.title).toBe('Midterm')
    expect(body.questions[0]).toEqual({ text: '2 + 2?', choices: ['3', '4'], correct_choice: 1 })
  })
})
