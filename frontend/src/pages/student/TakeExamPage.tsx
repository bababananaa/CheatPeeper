import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { startExam, submitExam, uploadRecording, type StartedExam } from '../../api/student.ts'
import { useAuth } from '../../auth/AuthContext.tsx'
import Alert from '../../components/ui/Alert.tsx'
import AppShell from '../../components/ui/AppShell.tsx'
import Card from '../../components/ui/Card.tsx'
import PageHeader from '../../components/ui/PageHeader.tsx'
import PrimaryButton from '../../components/ui/PrimaryButton.tsx'
import SecondaryButton from '../../components/ui/SecondaryButton.tsx'
import Spinner from '../../components/ui/Spinner.tsx'
import { startRecording, type ExamRecorder } from '../../cv/examRecorder.ts'
import GazeMonitor from '../../cv/GazeMonitor.tsx'
import { formatRemaining } from '../../utils/datetime.ts'

export default function TakeExamPage() {
  const { session } = useAuth()
  const navigate = useNavigate()
  const { examId: examIdParam } = useParams()
  const examId = Number(examIdParam)

  const [exam, setExam] = useState<StartedExam | null>(null)
  const [answers, setAnswers] = useState<(number | null)[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [gazeError, setGazeError] = useState<string | null>(null)
  const [confirming, setConfirming] = useState(false)
  const [now, setNow] = useState(() => new Date())
  const [recordingNotice, setRecordingNotice] = useState<string | null>(null)
  const recorderRef = useRef<ExamRecorder | null>(null)
  const uploadRef = useRef<Promise<boolean> | null>(null)

  // A stable callback keeps the gaze monitor from restarting when the timer ticks.
  const handleGazeError = useCallback((message: string) => setGazeError(message), [])

  function handleStream(stream: MediaStream) {
    if (!exam || uploadRef.current) return

    const secondsLeft = (new Date(exam.ends_at).getTime() - Date.now()) / 1000
    recorderRef.current = startRecording(stream, secondsLeft)
    if (!recorderRef.current) setRecordingNotice("This browser can't record the camera.")
  }

  // Submitting and running out of time can both ask for this; it only uploads once.
  function saveRecording(token: string, sessionId: number): Promise<boolean> {
    uploadRef.current ??= (async () => {
      try {
        const video = await recorderRef.current?.stop()
        if (!video) return false
        await uploadRecording(token, sessionId, video)
        return true
      } catch {
        return false
      }
    })()
    return uploadRef.current
  }

  useEffect(() => {
    if (!session || !Number.isInteger(examId)) {
      setIsLoading(false)
      return
    }

    let active = true
    // Starting is safe to repeat: the backend returns the same session and
    // questions after a refresh, instead of creating a new attempt.
    startExam(session.token, examId)
      .then((result) => {
        if (!active) return
        setExam(result)
        setAnswers(result.questions.map(() => null))
      })
      .catch((err: unknown) => {
        if (active) setError(err instanceof Error ? err.message : 'Could not start the exam.')
      })
      .finally(() => {
        if (active) setIsLoading(false)
      })

    return () => {
      active = false
    }
  }, [session?.token, examId])

  useEffect(() => {
    if (!exam) return
    const interval = window.setInterval(() => setNow(new Date()), 1000)
    return () => window.clearInterval(interval)
  }, [exam])

  const expired = exam ? now.getTime() >= new Date(exam.ends_at).getTime() : false

  // An exam that runs out of time can't be submitted, but its recording is still saved.
  useEffect(() => {
    if (!expired || !session || !exam) return

    saveRecording(session.token, exam.session_id).then((saved) =>
      setRecordingNotice(saved ? 'Your camera recording was saved.' : 'Your camera recording could not be saved.'),
    )
  }, [expired])

  async function handleSubmit() {
    if (!session || !exam) return

    setError(null)
    setConfirming(false)
    setIsSubmitting(true)
    try {
      await submitExam(session.token, examId, answers)
      // Answers go first, so a slow video upload can't make them miss the deadline.
      const saved = await saveRecording(session.token, exam.session_id)
      const warning = saved ? '' : ' Your camera recording could not be saved, so tell your teacher.'
      navigate('/student', { state: { notice: `${exam.title} submitted.${warning}` } })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not submit the exam.')
    } finally {
      setIsSubmitting(false)
    }
  }

  if (!session) return null

  return (
    <AppShell>
      <PageHeader
        title={exam?.title ?? 'Exam'}
        subtitle={exam ? 'Answer the questions, then submit when you are done' : undefined}
        actions={
          <Link to="/student" className="text-[13px] font-medium text-turquoise-700 hover:opacity-70">
            Back to exams
          </Link>
        }
      />

      {error && <Alert role="alert">{error}</Alert>}
      {gazeError && <Alert role="alert">{gazeError}</Alert>}
      {recordingNotice && <Alert role="alert">{recordingNotice}</Alert>}
      {expired && (
        <Alert role="alert">Time is up. The exam has closed and answers can no longer be submitted.</Alert>
      )}

      {isLoading ? (
        <Card className="flex items-center justify-center gap-3 p-8 text-[15px] text-neutral-500" role="status">
          <Spinner tone="turquoise" />
          Starting exam...
        </Card>
      ) : !exam ? null : (
        <div className="space-y-6">
          <Card className="flex flex-wrap items-center justify-between gap-4 p-5">
            <div>
              <p className="text-[13px] font-medium text-neutral-500">Time remaining</p>
              <p className="mt-1 text-[32px] font-bold tabular-nums tracking-tight text-black">
                {formatRemaining(exam.ends_at, now)}
              </p>
            </div>
            <p className="max-w-xs text-[13px] leading-relaxed text-neutral-500">
              The timer comes from the server. Unanswered questions are sent as blank.
            </p>
          </Card>

          <ol className="space-y-4">
            {exam.questions.map((question, questionIndex) => (
              <li key={questionIndex}>
                <Card className="space-y-4 p-6">
                  <h2 className="text-[17px] font-semibold text-black">
                    {questionIndex + 1}. {question.text}
                  </h2>
                  <div className="space-y-2">
                    {question.choices.map((choice, choiceIndex) => (
                      <label
                        key={choiceIndex}
                        className={`flex cursor-pointer items-center gap-3 rounded-xl px-4 py-3 text-[15px] transition ${
                          answers[questionIndex] === choiceIndex
                            ? 'bg-turquoise-50 text-turquoise-700 ring-1 ring-turquoise-300'
                            : 'bg-neutral-50 text-black ring-1 ring-black/5 hover:bg-turquoise-50'
                        }`}
                      >
                        <input
                          type="radio"
                          name={`question-${questionIndex}`}
                          value={choiceIndex}
                          checked={answers[questionIndex] === choiceIndex}
                          onChange={() =>
                            setAnswers((current) =>
                              current.map((answer, index) =>
                                index === questionIndex ? choiceIndex : answer,
                              ),
                            )
                          }
                          className="size-5 shrink-0 accent-turquoise-600"
                        />
                        {choice}
                      </label>
                    ))}
                  </div>
                </Card>
              </li>
            ))}
          </ol>

          <Card className="space-y-3 p-5">
            <div>
              <h2 className="text-[17px] font-semibold text-black">Gaze monitoring</h2>
              <p className="mt-1 text-[13px] leading-relaxed text-neutral-500">
                Your camera is recorded without sound, and the video is uploaded for your teacher when you submit
                or time runs out. Stay on this page until then: leaving or refreshing loses what was recorded.
                Looking away or leaving the frame may be flagged to your teacher.
              </p>
            </div>
            <GazeMonitor
              token={session.token}
              examSessionId={exam.session_id}
              onError={handleGazeError}
              onStream={handleStream}
            />
          </Card>

          {confirming ? (
            <Card className="space-y-4 p-6">
              <div>
                <h2 className="text-[20px] font-semibold text-black">Submit exam?</h2>
                <p className="mt-1 text-[15px] leading-relaxed text-neutral-500">
                  You can't change your answers after submitting.
                </p>
              </div>
              <div className="flex flex-wrap gap-3">
                <PrimaryButton type="button" onClick={handleSubmit} loading={isSubmitting} loadingText="Submitting..." className="sm:w-auto sm:px-8">
                  Yes, submit
                </PrimaryButton>
                <SecondaryButton type="button" onClick={() => setConfirming(false)} disabled={isSubmitting}>
                  Keep editing
                </SecondaryButton>
              </div>
            </Card>
          ) : (
            <PrimaryButton
              type="button"
              onClick={() => setConfirming(true)}
              disabled={expired}
              loading={isSubmitting}
              loadingText="Submitting and saving recording..."
              className="sm:w-auto sm:px-8"
            >
              Submit exam
            </PrimaryButton>
          )}
        </div>
      )}
    </AppShell>
  )
}
