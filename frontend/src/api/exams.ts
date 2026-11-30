// Teacher exam routes from backend/exams.py. Pages pass the signed-in token in
// so every request is authorized as that teacher.

import { apiRequest, ApiError } from './client.ts'

export type QuestionData = {
  text: string
  choices: string[]
  correct_choice: number
}

export type ExamData = {
  title: string
  starts_at: string
  ends_at: string
  questions: QuestionData[]
}

export type ExamSummary = {
  id: number
  title: string
  starts_at: string
  ends_at: string
}

export type TeacherExam = ExamSummary & {
  questions: QuestionData[]
}

export type AssignedStudent = {
  id: number
  username: string
  email: string
}

const json = { 'Content-Type': 'application/json' }

export function listExams(token: string): Promise<ExamSummary[]> {
  return apiRequest<ExamSummary[]>('/exams', { token })
}

export async function getExam(token: string, examId: number): Promise<TeacherExam> {
  try {
    return await apiRequest<TeacherExam>(`/exams/${examId}`, { token })
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) {
      throw new Error('Exam not found.')
    }
    throw error
  }
}

export function createExam(token: string, data: ExamData): Promise<TeacherExam> {
  return apiRequest<TeacherExam>('/exams', {
    method: 'POST',
    headers: json,
    body: JSON.stringify(data),
    token,
  })
}

// A 409 is left as ApiError so the edit page can detect locked questions.
export function updateExam(token: string, examId: number, data: ExamData): Promise<TeacherExam> {
  return apiRequest<TeacherExam>(`/exams/${examId}`, {
    method: 'PUT',
    headers: json,
    body: JSON.stringify(data),
    token,
  })
}

export async function listAssignedStudents(token: string, examId: number): Promise<AssignedStudent[]> {
  try {
    return await apiRequest<AssignedStudent[]>(`/exams/${examId}/students`, { token })
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) {
      throw new Error('Exam not found.')
    }
    throw error
  }
}

export async function assignStudent(token: string, examId: number, email: string): Promise<AssignedStudent> {
  try {
    return await apiRequest<AssignedStudent>(`/exams/${examId}/students`, {
      method: 'POST',
      headers: json,
      body: JSON.stringify({ email }),
      token,
    })
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) {
      throw new Error('No verified student with that email.')
    }
    if (error instanceof ApiError && error.status === 409) {
      throw new Error('Student is already assigned.')
    }
    throw error
  }
}
