import { useEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { listMyExams, type StudentExam, type StudentExamStatus } from '../../api/student.ts'
import { useAuth } from '../../auth/AuthContext.tsx'
import Alert from '../../components/ui/Alert.tsx'
import AppShell from '../../components/ui/AppShell.tsx'
import Card from '../../components/ui/Card.tsx'
import EmptyState from '../../components/ui/EmptyState.tsx'
import PageHeader from '../../components/ui/PageHeader.tsx'
import PrimaryLink from '../../components/ui/PrimaryLink.tsx'
import Spinner from '../../components/ui/Spinner.tsx'
import StatusBadge from '../../components/ui/StatusBadge.tsx'
import { examAvailability, formatExamWindow } from '../../utils/datetime.ts'

const statusLabels: Record<StudentExamStatus, string> = {
  not_started: 'Not started',
  in_progress: 'In progress',
  submitted: 'Submitted',
}

const statusTones = {
  not_started: 'neutral',
  in_progress: 'info',
  submitted: 'success',
} as const

export default function StudentDashboardPage() {
  const { session } = useAuth()
  const location = useLocation()
  const notice = (location.state as { notice?: string } | null)?.notice
  const [exams, setExams] = useState<StudentExam[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!session) return

    let active = true
    listMyExams(session.token)
      .then((result) => {
        if (active) setExams(result)
      })
      .catch((err: unknown) => {
        if (active) setError(err instanceof Error ? err.message : 'Could not load exams.')
      })
      .finally(() => {
        if (active) setIsLoading(false)
      })

    return () => {
      active = false
    }
  }, [session?.token])

  if (!session) return null

  return (
    <AppShell>
      <PageHeader title="My exams" subtitle="Exams your teacher assigned to you" />

      {error && <Alert role="alert">{error}</Alert>}
      {notice && <Alert tone="success">{notice}</Alert>}

      {isLoading ? (
        <Card className="flex items-center justify-center gap-3 p-8 text-[15px] text-neutral-500" role="status">
          <Spinner tone="turquoise" />
          Loading exams...
        </Card>
      ) : exams.length === 0 ? (
        <EmptyState title="No exams yet" message="Assigned exams will appear here." />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {exams.map((exam) => {
            const availability = examAvailability(exam.starts_at, exam.ends_at)

            return (
              <Card key={exam.id} className="flex h-full flex-col p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <h2 className="text-[20px] font-semibold text-black">{exam.title}</h2>
                  <StatusBadge tone={statusTones[exam.status]}>{statusLabels[exam.status]}</StatusBadge>
                </div>
                <p className="mt-2 text-[13px] leading-relaxed text-neutral-500">
                  {formatExamWindow(exam.starts_at, exam.ends_at)}
                </p>
                <div className="mt-4 flex flex-wrap items-center gap-3">
                  {exam.status === 'submitted' ? null : availability === 'upcoming' ? (
                    <StatusBadge tone="info">Not open yet</StatusBadge>
                  ) : availability === 'closed' ? (
                    <StatusBadge tone="warning">Closed</StatusBadge>
                  ) : (
                    <PrimaryLink to={`/student/exams/${exam.id}`}>
                      {exam.status === 'in_progress' ? 'Continue exam' : 'Start exam'}
                    </PrimaryLink>
                  )}
                </div>
              </Card>
            )
          })}
        </div>
      )}
    </AppShell>
  )
}
