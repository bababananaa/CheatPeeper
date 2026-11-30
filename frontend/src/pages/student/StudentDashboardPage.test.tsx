import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthProvider } from '../../auth/AuthContext.tsx'
import StudentDashboardPage from './StudentDashboardPage.tsx'

const now = Date.now()
const hour = 60 * 60 * 1000
const iso = (offset: number) => new Date(now + offset).toISOString()

function mockFetch(exams: object[]) {
  const fakeFetch = vi.fn((url: string) => {
    if (url.endsWith('/users/me')) {
      return Promise.resolve(
        new Response(
          JSON.stringify({ id: 2, username: 'sam', email: 'sam@ufl.edu', role: 'student', is_verified: true }),
          { status: 200 },
        ),
      )
    }
    if (url.endsWith('/my/exams')) {
      return Promise.resolve(new Response(JSON.stringify(exams), { status: 200 }))
    }
    return Promise.resolve(new Response('{}', { status: 404 }))
  })

  vi.stubGlobal('fetch', fakeFetch)
}

function renderPage() {
  return render(
    <MemoryRouter>
      <AuthProvider>
        <StudentDashboardPage />
      </AuthProvider>
    </MemoryRouter>,
  )
}

describe('StudentDashboardPage', () => {
  beforeEach(() => sessionStorage.setItem('cheatpeeper.token', 'fake-token'))

  it('shows exam status and only links to exams that are open', async () => {
    mockFetch([
      {
        id: 1,
        title: 'Open exam',
        starts_at: iso(-hour),
        ends_at: iso(hour),
        status: 'not_started',
      },
      {
        id: 2,
        title: 'Upcoming exam',
        starts_at: iso(hour),
        ends_at: iso(2 * hour),
        status: 'not_started',
      },
      {
        id: 3,
        title: 'Missed exam',
        starts_at: iso(-2 * hour),
        ends_at: iso(-hour),
        status: 'not_started',
      },
      {
        id: 4,
        title: 'Finished exam',
        starts_at: iso(-2 * hour),
        ends_at: iso(-hour),
        status: 'submitted',
      },
    ])
    renderPage()

    expect(await screen.findByText('Open exam')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Start exam' })).toHaveAttribute('href', '/student/exams/1')
    expect(screen.getByText('Not open yet')).toBeInTheDocument()
    expect(screen.getByText('Closed')).toBeInTheDocument()
    expect(screen.getByText('Submitted')).toBeInTheDocument()
    expect(screen.getAllByRole('link')).toHaveLength(1)
  })

  it('shows an empty state when no exams are assigned', async () => {
    mockFetch([])
    renderPage()

    expect(await screen.findByText('No exams yet')).toBeInTheDocument()
  })
})
