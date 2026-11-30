import { useEffect, useState, type FormEvent } from 'react'
import { Link, useLocation, useParams } from 'react-router-dom'
import {
  assignStudent,
  getExam,
  listAssignedStudents,
  type AssignedStudent,
  type TeacherExam,
} from '../../api/exams.ts'
import { useAuth } from '../../auth/AuthContext.tsx'
import Alert from '../../components/ui/Alert.tsx'
import AppShell from '../../components/ui/AppShell.tsx'
import Card from '../../components/ui/Card.tsx'
import PageHeader from '../../components/ui/PageHeader.tsx'
import SecondaryButton from '../../components/ui/SecondaryButton.tsx'
import Spinner from '../../components/ui/Spinner.tsx'
import TextField from '../../components/ui/TextField.tsx'
import { formatExamWindow } from '../../utils/datetime.ts'

const UF_EMAIL_PATTERN = /^[^\s@]+@ufl\.edu$/

type DetailLocationState = { notice?: string } | null

export default function ExamDetailPage() {
  const { session } = useAuth()
  const { examId: examIdParam } = useParams()
  const examId = Number(examIdParam)
  const location = useLocation()

  const [exam, setExam] = useState<TeacherExam | null>(null)
  const [students, setStudents] = useState<AssignedStudent[]>([])
  const [email, setEmail] = useState('')
  const [isLoading, setIsLoading] = useState(true)
  const [isAssigning, setIsAssigning] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>((location.state as DetailLocationState)?.notice ?? null)

  useEffect(() => {
    if (!session || !Number.isInteger(examId)) {
      setIsLoading(false)
      return
    }

    let active = true
    Promise.all([getExam(session.token, examId), listAssignedStudents(session.token, examId)])
      .then(([loadedExam, loadedStudents]) => {
        if (!active) return
        setExam(loadedExam)
        setStudents(loadedStudents)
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

  async function handleAssign(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!session) return

    setError(null)
    setNotice(null)

    const cleanEmail = email.trim().toLowerCase()
    if (!UF_EMAIL_PATTERN.test(cleanEmail)) {
      setError('Please use a @ufl.edu email.')
      return
    }

    setIsAssigning(true)
    try {
      const student = await assignStudent(session.token, examId, cleanEmail)
      setStudents((current) => [...current, student].sort((a, b) => a.email.localeCompare(b.email)))
      setEmail('')
      setNotice(`${student.email} is now assigned.`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not assign that student.')
    } finally {
      setIsAssigning(false)
    }
  }

  if (!session) return null

  return (
    <AppShell>
      <PageHeader
        title={exam?.title ?? 'Exam'}
        subtitle={exam ? formatExamWindow(exam.starts_at, exam.ends_at) : undefined}
        actions={
          <Link
            to={`/teacher/exams/${examId}/edit`}
            className="inline-flex h-11 items-center justify-center rounded-xl bg-white px-4 text-[15px] font-semibold text-turquoise-700 ring-1 ring-turquoise-200 transition hover:bg-turquoise-50"
          >
            Edit exam
          </Link>
        }
      />

      {error && <Alert role="alert">{error}</Alert>}
      {notice && <Alert tone="success">{notice}</Alert>}

      {isLoading ? (
        <Card className="flex items-center justify-center gap-3 p-8 text-[15px] text-neutral-500" role="status">
          <Spinner tone="turquoise" />
          Loading exam...
        </Card>
      ) : !exam ? null : (
        <div className="space-y-6">
          <Link
            to={`/teacher/exams/${examId}/sessions`}
            className="inline-flex h-11 items-center justify-center rounded-xl bg-turquoise-700 px-4 font-semibold text-white"
          >
            Review exam sessions
          </Link>
          <Card className="p-6">
            <h2 className="text-[20px] font-semibold text-black">Questions</h2>
            <ol className="mt-4 space-y-3">
              {exam.questions.map((question, questionIndex) => (
                <li key={questionIndex} className="rounded-2xl bg-neutral-50 p-4 ring-1 ring-black/5">
                  <p className="text-[15px] font-medium text-black">
                    {questionIndex + 1}. {question.text}
                  </p>
                  <ul className="mt-2 space-y-1 pl-5 text-[14px]">
                    {question.choices.map((choice, choiceIndex) => (
                      <li
                        key={choiceIndex}
                        className={
                          choiceIndex === question.correct_choice
                            ? 'font-semibold text-turquoise-700'
                            : 'text-neutral-500'
                        }
                      >
                        {choice}
                        {choiceIndex === question.correct_choice && ' ✓'}
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
            </ol>
          </Card>

          <Card className="space-y-5 p-6">
            <div>
              <h2 className="text-[20px] font-semibold text-black">Assigned students</h2>
              <p className="mt-1 text-[13px] text-neutral-500">
                Students must have verified UF accounts.
              </p>
            </div>

            <form onSubmit={handleAssign} noValidate className="flex flex-col gap-3 sm:flex-row sm:items-end">
              <div className="flex-1">
                <TextField
                  id="assign-student-email"
                  label="Student email"
                  type="email"
                  placeholder="albert@ufl.edu"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                />
              </div>
              <SecondaryButton type="submit" disabled={isAssigning}>
                {isAssigning ? 'Assigning...' : 'Assign student'}
              </SecondaryButton>
            </form>

            {students.length === 0 ? (
              <p className="rounded-xl bg-neutral-50 px-4 py-3 text-[15px] text-neutral-500">
                No students assigned yet.
              </p>
            ) : (
              <ul className="divide-y divide-neutral-200 rounded-xl ring-1 ring-black/5">
                {students.map((student) => (
                  <li key={student.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                    <span className="text-[15px] font-medium text-black">{student.username}</span>
                    <span className="text-[13px] text-neutral-500">{student.email}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      )}
    </AppShell>
  )
}
