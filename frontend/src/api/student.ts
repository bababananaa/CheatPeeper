// Student routes from backend/student.py. These are different from the teacher
// /exams routes and never include correct answers.

import { apiRequest } from './client.ts'

export type StudentExamStatus = 'not_started' | 'in_progress' | 'submitted'

export type StudentExam = {
  id: number
  title: string
  starts_at: string
  ends_at: string
  status: StudentExamStatus
}

export type StudentQuestion = {
  text: string
  choices: string[]
}

export type StartedExam = {
  session_id: number
  title: string
  ends_at: string
  questions: StudentQuestion[]
}

export function listMyExams(token: string): Promise<StudentExam[]> {
  return apiRequest<StudentExam[]>('/my/exams', { token })
}

export function startExam(token: string, examId: number): Promise<StartedExam> {
  return apiRequest<StartedExam>(`/my/exams/${examId}/start`, {
    method: 'POST',
    token,
  })
}

export function submitExam(
  token: string,
  examId: number,
  answers: (number | null)[],
): Promise<{ detail: string }> {
  return apiRequest<{ detail: string }>(`/my/exams/${examId}/submit`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ answers }),
    token,
  })
}
