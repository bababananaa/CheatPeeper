import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { listExams, type ExamSummary } from '../../api/exams.ts'
import { useAuth } from '../../auth/AuthContext.tsx'
import Alert from '../../components/ui/Alert.tsx'
import AppShell from '../../components/ui/AppShell.tsx'
import Card from '../../components/ui/Card.tsx'
import EmptyState from '../../components/ui/EmptyState.tsx'
import PageHeader from '../../components/ui/PageHeader.tsx'
import PrimaryLink from '../../components/ui/PrimaryLink.tsx'
import Spinner from '../../components/ui/Spinner.tsx'
import { formatExamWindow } from '../../utils/datetime.ts'

export default function TeacherDashboardPage() {
  const { session } = useAuth()
  const [exams, setExams] = useState<ExamSummary[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!session) return

    let active = true
    listExams(session.token)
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
      <PageHeader
        title="Exams"
        subtitle="Create and manage your exams"
        actions={<PrimaryLink to="/teacher/exams/new">New Exam</PrimaryLink>}
      />

      {error && <Alert role="alert">{error}</Alert>}

      {isLoading ? (
        <Card className="flex items-center justify-center gap-3 p-8 text-[15px] text-neutral-500" role="status">
          <Spinner tone="turquoise" />
          Loading exams...
        </Card>
      ) : exams.length === 0 ? (
        <EmptyState
          title="No exams yet"
          message="Create your first exam, then assign verified students to it."
          action={<PrimaryLink to="/teacher/exams/new">Create exam</PrimaryLink>}
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {exams.map((exam) => (
            <Link
              key={exam.id}
              to={`/teacher/exams/${exam.id}`}
              className="block rounded-3xl transition hover:-translate-y-0.5 focus:outline-none focus:ring-2 focus:ring-turquoise-400"
            >
              <Card className="h-full p-5">
                <h2 className="text-[20px] font-semibold text-black">{exam.title}</h2>
                <p className="mt-2 text-[13px] leading-relaxed text-neutral-500">
                  {formatExamWindow(exam.starts_at, exam.ends_at)}
                </p>
                <p className="mt-4 text-[13px] font-medium text-turquoise-700">Open exam →</p>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </AppShell>
  )
}
