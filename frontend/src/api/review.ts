import { apiRequest } from './client.ts'

export type StudentResult = {
  session_id: number
  student_id: number
  username: string
  email: string
  status: string
  started_at: string | null
  submitted_at: string | null
  score: number | null
  question_count: number
  flag_count: number
  alert_count: number
}

export function listResults(token: string, examId: number) {
  return apiRequest<StudentResult[]>(
    `/exams/${examId}/results`,
    { token }
  )
}

export async function getRecording(
  token: string,
  sessionId: number
): Promise<Blob | null> {
  const apiUrl =
    import.meta.env.VITE_API_URL || 'http://localhost:8000'

  const response = await fetch(
    `${apiUrl}/sessions/${sessionId}/recording`,
    {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    }
  )

  if (response.status === 404) return null

  if (!response.ok) {
    throw new Error('Could not retrieve recording.')
  }

  return response.blob()
}