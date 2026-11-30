import { useState, type FormEvent } from 'react'
import type { ExamData, QuestionData, TeacherExam } from '../../api/exams.ts'
import { fromDateTimeLocal, toDateTimeLocal } from '../../utils/datetime.ts'
import Alert from '../ui/Alert.tsx'
import Card from '../ui/Card.tsx'
import LinkButton from '../ui/LinkButton.tsx'
import PrimaryButton from '../ui/PrimaryButton.tsx'
import SecondaryButton from '../ui/SecondaryButton.tsx'
import TextField from '../ui/TextField.tsx'

type QuestionDraft = {
  text: string
  choices: string[]
  correct_choice: string
}

type Props = {
  initial?: TeacherExam
  submitLabel: string
  loadingText: string
  loading?: boolean
  error?: string | null
  lockedQuestions?: boolean
  onSubmit: (data: ExamData) => void | Promise<void>
  onCancel?: () => void
}

function blankQuestion(): QuestionDraft {
  return { text: '', choices: ['', ''], correct_choice: '0' }
}

function draftsFrom(questions: QuestionData[]): QuestionDraft[] {
  return questions.map((question) => ({
    text: question.text,
    choices: [...question.choices],
    correct_choice: String(question.correct_choice),
  }))
}

function validate(title: string, startsAt: string, endsAt: string, questions: QuestionDraft[]): string | null {
  if (!title.trim()) return 'Please enter a title.'
  if (title.trim().length > 200) return 'Keep the title under 200 characters.'
  if (!startsAt || !endsAt) return 'Please choose a start and end time.'

  const start = new Date(startsAt)
  const end = new Date(endsAt)
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return 'Please choose valid times.'
  if (end <= start) return 'The end time must be after the start time.'
  if (questions.length < 1) return 'Add at least one question.'

  for (const [index, question] of questions.entries()) {
    if (!question.text.trim()) return `Question ${index + 1} needs text.`
    if (question.choices.length < 2) return `Question ${index + 1} needs at least two choices.`
    if (question.choices.some((choice) => !choice.trim())) {
      return `Question ${index + 1} has an empty choice.`
    }
    const correct = Number(question.correct_choice)
    if (!Number.isInteger(correct) || correct < 0 || correct >= question.choices.length) {
      return `Question ${index + 1} needs a correct answer.`
    }
  }

  return null
}

// One form for both create and edit. The question editor is a small state
// machine that mirrors the backend limits (1–200 questions, 2–10 choices).
export default function ExamForm({
  initial,
  submitLabel,
  loadingText,
  loading = false,
  error,
  lockedQuestions = false,
  onSubmit,
  onCancel,
}: Props) {
  const [title, setTitle] = useState(initial?.title ?? '')
  const [startsAt, setStartsAt] = useState(initial ? toDateTimeLocal(initial.starts_at) : '')
  const [endsAt, setEndsAt] = useState(initial ? toDateTimeLocal(initial.ends_at) : '')
  const [questions, setQuestions] = useState<QuestionDraft[]>(
    initial ? draftsFrom(initial.questions) : [blankQuestion()],
  )
  const [validationError, setValidationError] = useState<string | null>(null)

  // Once a student starts, the backend refuses changed questions. Show the
  // original ones read-only and send them back unchanged on save.
  const visibleQuestions = lockedQuestions && initial ? draftsFrom(initial.questions) : questions
  const message = error ?? validationError

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setValidationError(null)

    const problem = validate(title, startsAt, endsAt, visibleQuestions)
    if (problem) {
      setValidationError(problem)
      return
    }

    const data: ExamData = {
      title: title.trim(),
      starts_at: fromDateTimeLocal(startsAt),
      ends_at: fromDateTimeLocal(endsAt),
      questions: (lockedQuestions && initial ? initial.questions : visibleQuestions).map((question) => ({
        text: question.text.trim(),
        choices: question.choices.map((choice) => choice.trim()),
        correct_choice: Number(question.correct_choice),
      })),
    }

    await onSubmit(data)
  }

  function updateQuestion(index: number, patch: Partial<QuestionDraft>) {
    setQuestions((current) => current.map((question, i) => (i === index ? { ...question, ...patch } : question)))
  }

  function updateChoice(questionIndex: number, choiceIndex: number, value: string) {
    setQuestions((current) =>
      current.map((question, i) =>
        i === questionIndex
          ? { ...question, choices: question.choices.map((choice, j) => (j === choiceIndex ? value : choice)) }
          : question,
      ),
    )
  }

  function addChoice(questionIndex: number) {
    setQuestions((current) =>
      current.map((question, i) =>
        i === questionIndex && question.choices.length < 10
          ? { ...question, choices: [...question.choices, ''] }
          : question,
      ),
    )
  }

  function removeChoice(questionIndex: number, choiceIndex: number) {
    setQuestions((current) =>
      current.map((question, i) => {
        if (i !== questionIndex || question.choices.length <= 2) return question

        const correct = Number(question.correct_choice)
        let nextCorrect = question.correct_choice
        if (correct === choiceIndex) nextCorrect = '0'
        if (correct > choiceIndex) nextCorrect = String(correct - 1)

        return {
          ...question,
          choices: question.choices.filter((_, j) => j !== choiceIndex),
          correct_choice: nextCorrect,
        }
      }),
    )
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-6">
      <Card className="space-y-4 p-6">
        <TextField
          id="exam-title"
          label="Title"
          placeholder="Midterm exam"
          value={title}
          onChange={(event) => setTitle(event.target.value)}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            id="exam-starts-at"
            label="Starts at"
            type="datetime-local"
            value={startsAt}
            onChange={(event) => setStartsAt(event.target.value)}
          />
          <TextField
            id="exam-ends-at"
            label="Ends at"
            type="datetime-local"
            value={endsAt}
            onChange={(event) => setEndsAt(event.target.value)}
          />
        </div>
      </Card>

      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-[20px] font-semibold text-black">Questions</h2>
            <p className="mt-1 text-[13px] text-neutral-500">Mark the correct answer for each question.</p>
          </div>
          {!lockedQuestions && (
            <SecondaryButton
              type="button"
              onClick={() => setQuestions((current) => [...current, blankQuestion()])}
            >
              Add question
            </SecondaryButton>
          )}
        </div>

        {lockedQuestions && (
          <Alert tone="info">
            Questions are locked because a student has started. You can still change the title and schedule.
          </Alert>
        )}

        {visibleQuestions.map((question, questionIndex) => (
          <Card key={questionIndex} className="space-y-4 bg-neutral-50 p-5">
            <div className="flex items-center justify-between">
              <h3 className="text-[17px] font-semibold text-black">Question {questionIndex + 1}</h3>
              {!lockedQuestions && visibleQuestions.length > 1 && (
                <LinkButton
                  className="text-[13px]"
                  onClick={() => setQuestions((current) => current.filter((_, i) => i !== questionIndex))}
                >
                  Remove question
                </LinkButton>
              )}
            </div>

            <TextField
              id={`question-${questionIndex}-text`}
              label={`Question ${questionIndex + 1} text`}
              placeholder="What should students answer?"
              value={question.text}
              disabled={lockedQuestions}
              onChange={(event) => updateQuestion(questionIndex, { text: event.target.value })}
            />

            <div className="space-y-3">
              <p className="text-[13px] font-medium text-neutral-500">Choices</p>
              {question.choices.map((choice, choiceIndex) => (
                <div key={choiceIndex} className="flex items-start gap-3">
                  <input
                    type="radio"
                    name={`correct-${questionIndex}`}
                    aria-label={`Correct answer ${choiceIndex + 1} for question ${questionIndex + 1}`}
                    checked={question.correct_choice === String(choiceIndex)}
                    disabled={lockedQuestions}
                    onChange={() => updateQuestion(questionIndex, { correct_choice: String(choiceIndex) })}
                    className="mt-8 size-5 shrink-0 accent-turquoise-600"
                  />
                  <div className="flex-1">
                    <TextField
                      id={`question-${questionIndex}-choice-${choiceIndex}`}
                      label={`Choice ${choiceIndex + 1} for question ${questionIndex + 1}`}
                      value={choice}
                      disabled={lockedQuestions}
                      onChange={(event) => updateChoice(questionIndex, choiceIndex, event.target.value)}
                    />
                  </div>
                  {!lockedQuestions && question.choices.length > 2 && (
                    <LinkButton
                      className="mt-8 text-[13px]"
                      onClick={() => removeChoice(questionIndex, choiceIndex)}
                    >
                      Remove
                    </LinkButton>
                  )}
                </div>
              ))}
              {!lockedQuestions && question.choices.length < 10 && (
                <LinkButton className="text-[13px]" onClick={() => addChoice(questionIndex)}>
                  Add choice
                </LinkButton>
              )}
            </div>
          </Card>
        ))}
      </section>

      {message && <Alert role="alert">{message}</Alert>}

      <div className="flex flex-wrap gap-3">
        <PrimaryButton type="submit" loading={loading} loadingText={loadingText} className="sm:w-auto sm:px-8">
          {submitLabel}
        </PrimaryButton>
        {onCancel && (
          <SecondaryButton type="button" onClick={onCancel}>
            Cancel
          </SecondaryButton>
        )}
      </div>
    </form>
  )
}
