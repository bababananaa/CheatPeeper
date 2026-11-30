import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { createExam, type ExamData } from '../../api/exams.ts'
import { useAuth } from '../../auth/AuthContext.tsx'
import ExamForm from '../../components/exams/ExamForm.tsx'
import AppShell from '../../components/ui/AppShell.tsx'
import PageHeader from '../../components/ui/PageHeader.tsx'

export default function CreateExamPage() {
  const { session } = useAuth()
  const navigate = useNavigate()
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleSubmit(data: ExamData) {
    if (!session) return

    setError(null)
    setIsSaving(true)
    try {
      const exam = await createExam(session.token, data)
      navigate(`/teacher/exams/${exam.id}`, { state: { notice: 'Exam created.' } })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create the exam.')
    } finally {
      setIsSaving(false)
    }
  }

  if (!session) return null

  return (
    <AppShell>
      <PageHeader
        title="New exam"
        subtitle="Add questions and choose the correct answers"
        actions={
          <Link to="/teacher" className="text-[13px] font-medium text-turquoise-700 hover:opacity-70">
            Back to exams
          </Link>
        }
      />
      <ExamForm
        submitLabel="Create exam"
        loadingText="Creating exam..."
        loading={isSaving}
        error={error}
        onSubmit={handleSubmit}
        onCancel={() => navigate('/teacher')}
      />
    </AppShell>
  )
}
