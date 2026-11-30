import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthProvider } from '../../auth/AuthContext.tsx'
import TakeExamPage from './TakeExamPage.tsx'

// The real monitor asks for a camera and loads a model from the network, so
// tests only need to know that the exam screen embeds it.
vi.mock('../../cv/GazeMonitor.tsx', () => ({ default: () => 'Gaze monitor' }))

const STARTED = {
  session_id: 42,
  title: 'Midterm',
  ends_at: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
  questions: [
    { text: '2 + 2?', choices: ['3', '4'] },
    { text: 'Capital of France?', choices: ['Paris', 'London'] },
  ],
}

function mockFetch(startStatus = 200) {
  const fakeFetch = vi.fn((url: string, _init?: RequestInit) => {
    if (url.endsWith('/users/me')) {
      return Promise.resolve(
        new Response(
          JSON.stringify({ id: 2, username: 'sam', email: 'sam@ufl.edu', role: 'student', is_verified: true }),
          { status: 200 },
        ),
      )
    }
    if (url.endsWith('/my/exams/7/start')) {
      const body = startStatus === 200 ? STARTED : { detail: 'This exam has closed' }
      return Promise.resolve(new Response(JSON.stringify(body), { status: startStatus }))
    }
    if (url.endsWith('/my/exams/7/submit')) {
      return Promise.resolve(new Response(JSON.stringify({ detail: 'Exam submitted' }), { status: 200 }))
    }
    return Promise.resolve(new Response('{}', { status: 404 }))
  })

  vi.stubGlobal('fetch', fakeFetch)
  return fakeFetch
}

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/student/exams/7']}>
      <AuthProvider>
        <Routes>
          <Route path="/student/exams/:examId" element={<TakeExamPage />} />
          <Route path="/student" element={<p>Student dashboard</p>} />
        </Routes>
      </AuthProvider>
    </MemoryRouter>,
  )
}

describe('TakeExamPage', () => {
  beforeEach(() => sessionStorage.setItem('cheatpeeper.token', 'fake-token'))

  it('starts the exam, collects answers, and submits after confirmation', async () => {
    const user = userEvent.setup()
    const fakeFetch = mockFetch()
    renderPage()

    expect(await screen.findByText(/2 \+ 2\?/)).toBeInTheDocument()
    expect(screen.getByText(/Capital of France/)).toBeInTheDocument()
    expect(screen.getByText('Gaze monitor')).toBeInTheDocument()
    expect(screen.getByText(/^\d+:\d{2}$/)).toBeInTheDocument()

    await user.click(screen.getByRole('radio', { name: '4' }))
    await user.click(screen.getByRole('button', { name: 'Submit exam' }))

    expect(screen.getByText('Submit exam?')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Yes, submit' }))

    expect(await screen.findByText('Student dashboard')).toBeInTheDocument()

    const submitCall = fakeFetch.mock.calls.find(([_url, init]) => init?.method === 'POST' && String(_url).endsWith('/submit'))
    expect(JSON.parse(String(submitCall?.[1]?.body))).toEqual({ answers: [1, null] })
  })

  it('shows the server message when the exam cannot be started', async () => {
    mockFetch(409)
    renderPage()

    expect(await screen.findByText('This exam has closed')).toBeInTheDocument()
    expect(screen.queryByText(/2 \+ 2\?/)).not.toBeInTheDocument()
  })
})
