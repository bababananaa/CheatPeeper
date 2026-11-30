import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { getExam, updateExam, type ExamData, type TeacherExam } from '../../api/exams.ts'
import { ApiError } from '../../api/client.ts'
import { useAuth } from '../../auth/AuthContext.tsx'
import ExamForm from '../../components/exams/ExamForm.tsx'
import Alert from '../../components/ui/Alert.tsx'
import AppShell from '../../components/ui/AppShell.tsx'
import Card from '../../components/ui/Card.tsx'
import PageHeader from '../../components/ui/PageHeader.tsx'
import Spinner from '../../components/ui/Spinner.tsx'

export default function EditExamPage() {
  const { session } = useAuth()
  const navigate = useNavigate()
  const { examId: examIdParam } = useParams()
  const examId = Number(examIdParam)

  const [exam, setExam] = useState<TeacherExam | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [lockedQuestions, setLockedQuestions] = useState(false)

  useEffect(() => {
    if (!session || !Number.isInteger(examId)) {
      setIsLoading(false)
      return
    }

    let active = true
    getExam(session.token, examId)
      .then((result) => {
        if (active) setExam(result)
      })
      .catch((err: unknown) => {
        if (active) setError(err instanceof Error ? err.message : 'Could not load the exam.')
      })
      .finally(() => {
        if (active) setIsLoading(false)
      })

    return () => {
      active = false
    }
  }, [session?.token, examId])

  async function handleSubmit(data: ExamData) {
    if (!session || !exam) return

    setError(null)
    setIsSaving(true)
    try {
      await updateExam(session.token, examId, data)
      navigate(`/teacher/exams/${examId}`, { state: { notice: 'Changes saved.' } })
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        setLockedQuestions(true)
      } else {
        setError(err instanceof Error ? err.message : 'Could not save the exam.')
      }
    } finally {
      setIsSaving(false)
    }
  }

  if (!session) return null

  return (
    <AppShell>
      <PageHeader
        title="Edit exam"
        subtitle={exam?.title}
        actions={
          <Link to={`/teacher/exams/${examId}`} className="text-[13px] font-medium text-turquoise-700 hover:opacity-70">
            Back to exam
          </Link>
        }
      />

      {isLoading ? (
        <Card className="flex items-center justify-center gap-3 p-8 text-[15px] text-neutral-500" role="status">
          <Spinner tone="turquoise" />
          Loading exam...
        </Card>
      ) : !exam ? (
        <Alert role="alert">{error ?? 'Exam not found.'}</Alert>
      ) : (
        <ExamForm
          initial={exam}
          submitLabel="Save changes"
          loadingText="Saving..."
          loading={isSaving}
          error={error}
          lockedQuestions={lockedQuestions}
          onSubmit={handleSubmit}
          onCancel={() => navigate(`/teacher/exams/${examId}`)}
        />
      )}
    </AppShell>
  )
}
