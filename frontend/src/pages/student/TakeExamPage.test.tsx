import { render, screen } from '@testing-library/react'
import { useEffect } from 'react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthProvider } from '../../auth/AuthContext.tsx'
import TakeExamPage from './TakeExamPage.tsx'

// The real monitor asks for a camera and loads a model from the network, so
// this one just hands the screen a pretend camera stream.
vi.mock('../../cv/GazeMonitor.tsx', () => ({
  default: function FakeGazeMonitor({ onStream }: { onStream: (stream: MediaStream) => void }) {
    useEffect(() => onStream({} as MediaStream), [])
    return 'Gaze monitor'
  },
}))

const stopRecording = vi.fn(async () => new Blob(['video'], { type: 'video/webm' }))
vi.mock('../../cv/examRecorder.ts', () => ({ startRecording: () => ({ stop: stopRecording }) }))

const STARTED = {
  session_id: 42,
  title: 'Midterm',
  ends_at: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
  questions: [
    { text: '2 + 2?', choices: ['3', '4'] },
    { text: 'Capital of France?', choices: ['Paris', 'London'] },
  ],
}

function mockFetch(startStatus = 200, uploadStatus = 201, endsAt = STARTED.ends_at) {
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
      const body = startStatus === 200 ? { ...STARTED, ends_at: endsAt } : { detail: 'This exam has closed' }
      return Promise.resolve(new Response(JSON.stringify(body), { status: startStatus }))
    }
    if (url.endsWith('/my/exams/7/submit')) {
      return Promise.resolve(new Response(JSON.stringify({ detail: 'Exam submitted' }), { status: 200 }))
    }
    if (url.endsWith('/sessions/42/recording')) {
      return Promise.resolve(new Response(JSON.stringify({ id: 1 }), { status: uploadStatus }))
    }
    return Promise.resolve(new Response('{}', { status: 404 }))
  })

  vi.stubGlobal('fetch', fakeFetch)
  return fakeFetch
}

// shows what the exam screen passed along to the dashboard
function Dashboard() {
  const state = useLocation().state as { notice: string }
  return (
    <>
      <p>Student dashboard</p>
      <p data-testid="notice">{state.notice}</p>
    </>
  )
}

const navigationNotice = () => screen.getByTestId('notice').textContent

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/student/exams/7']}>
      <AuthProvider>
        <Routes>
          <Route path="/student/exams/:examId" element={<TakeExamPage />} />
          <Route path="/student" element={<Dashboard />} />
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

    // the recording goes up after the answers
    const urls = fakeFetch.mock.calls.map(([url]) => url)
    const uploadIndex = urls.findIndex((url) => url.endsWith('/sessions/42/recording'))
    expect(uploadIndex).toBeGreaterThan(urls.findIndex((url) => url.endsWith('/submit')))
    const form = fakeFetch.mock.calls[uploadIndex][1]?.body as FormData
    expect((form.get('file') as File).name).toBe('recording.webm')
  })

  it('still submits and warns the student if the recording upload fails', async () => {
    const user = userEvent.setup()
    mockFetch(200, 413)
    renderPage()

    await user.click(await screen.findByRole('button', { name: 'Submit exam' }))
    await user.click(screen.getByRole('button', { name: 'Yes, submit' }))

    expect(await screen.findByText('Student dashboard')).toBeInTheDocument()
    expect(navigationNotice()).toContain('recording could not be saved')
  })

  it('uploads the recording when time runs out', async () => {
    const fakeFetch = mockFetch(200, 201, new Date(Date.now() - 1000).toISOString())
    renderPage()

    expect(await screen.findByText('Your camera recording was saved.')).toBeInTheDocument()
    expect(fakeFetch.mock.calls.filter(([url]) => url.endsWith('/recording'))).toHaveLength(1)
  })

  it('shows the server message when the exam cannot be started', async () => {
    mockFetch(409)
    renderPage()

    expect(await screen.findByText('This exam has closed')).toBeInTheDocument()
    expect(screen.queryByText(/2 \+ 2\?/)).not.toBeInTheDocument()
  })
})
