import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthProvider } from '../../auth/AuthContext.tsx'
import TeacherDashboardPage from './TeacherDashboardPage.tsx'

function mockFetch(exams: object[]) {
  const fakeFetch = vi.fn((url: string) => {
    if (url.endsWith('/users/me')) {
      return Promise.resolve(
        new Response(
          JSON.stringify({ id: 1, username: 'ava', email: 'ava@ufl.edu', role: 'teacher', is_verified: true }),
          { status: 200 },
        ),
      )
    }
    if (url.endsWith('/exams')) {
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
        <TeacherDashboardPage />
      </AuthProvider>
    </MemoryRouter>,
  )
}

describe('TeacherDashboardPage', () => {
  beforeEach(() => sessionStorage.setItem('cheatpeeper.token', 'fake-token'))

  it('lists the teacher exams', async () => {
    mockFetch([{ id: 7, title: 'Midterm', starts_at: '2026-12-01T14:00:00Z', ends_at: '2026-12-01T15:00:00Z' }])
    renderPage()

    expect(await screen.findByText('Midterm')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'New Exam' })).toBeInTheDocument()
  })

  it('shows an empty state when there are no exams', async () => {
    mockFetch([])
    renderPage()

    expect(await screen.findByText('No exams yet')).toBeInTheDocument()
  })
})
