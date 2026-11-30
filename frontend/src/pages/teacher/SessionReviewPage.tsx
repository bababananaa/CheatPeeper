
import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import {
  listResults,
  getRecording,
  type StudentResult,
} from '../../api/review.ts'
import { useAuth } from '../../auth/AuthContext.tsx'
import AppShell from '../../components/ui/AppShell.tsx'
import Card from '../../components/ui/Card.tsx'
import PageHeader from '../../components/ui/PageHeader.tsx'

function RecordingPlayer({
  token,
  sessionId,
}: {
  token: string
  sessionId: number
}) {
  const [requested, setRequested] = useState(false)
  const [videoUrl, setVideoUrl] = useState('')
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState('')

  useEffect(() => {
    if (!requested) return

    let active = true
    let objectUrl = ''

    setLoading(true)
    setMessage('')
    setVideoUrl('')

    getRecording(token, sessionId)
      .then((blob) => {
        if (!active) return

        if (!blob) {
          setMessage('No recording available for this session.')
          return
        }

        objectUrl = URL.createObjectURL(blob)
        setVideoUrl(objectUrl)
      })
      .catch((err: Error) => {
        if (active) setMessage(err.message)
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [requested, token, sessionId])

  return (
    <div className="mt-6 border-t pt-4">
      <h3 className="mb-3 font-semibold">
        Session Recording
      </h3>

      <button
        type="button"
        onClick={() => setRequested(!requested)}
        className="rounded-lg bg-teal-700 px-4 py-2 text-white hover:bg-teal-800"
      >
        {requested ? 'Hide recording' : 'View recording'}
      </button>

      {requested && (
        <div className="mt-4">
          {loading && <p>Loading recording...</p>}

          {message && (
            <p className="text-neutral-500">{message}</p>
          )}

          {videoUrl && (
            <video
              src={videoUrl}
              controls
              preload="metadata"
              className="w-full max-w-3xl rounded-lg bg-black"
              onError={() =>
                setMessage('Unable to play this video.')
              }
            />
          )}
        </div>
      )}
    </div>
  )
}

export default function SessionReviewPage() {
  const { session } = useAuth()
  const { examId } = useParams()
  const [results, setResults] = useState<StudentResult[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const token = session?.token

  useEffect(() => {
    if (!token) return

    let active = true

    listResults(token, Number(examId))
      .then((data) => {
        if (active) setResults(data)
      })
      .catch((err: Error) => {
        if (active) setError(err.message)
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [token, examId])

  return (
    <AppShell>
      <PageHeader
        title="Session Review"
        subtitle="Review student exam sessions and monitoring activity."
      />

      <Link
        to={`/teacher/exams/${examId}`}
        className="text-turquoise-700 font-medium"
      >
        Back to exam
      </Link>

      {loading && <p>Loading sessions...</p>}
      {error && <p role="alert">{error}</p>}

      {!loading && !error && results.length === 0 && (
        <Card className="p-6">
          No exam sessions found.
        </Card>
      )}

      <div className="space-y-4">
        {results.map((result) => (
          <Card key={result.session_id} className="p-6">
            <h2 className="text-xl font-semibold">
              {result.username}
            </h2>

            <p className="text-neutral-500">
              {result.email}
            </p>

            <div className="mt-4 grid grid-cols-2 gap-4">
              <div>
                <p className="text-neutral-500">Status</p>
                <p>{result.status}</p>
              </div>

              <div>
                <p className="text-neutral-500">Score</p>
                <p>{result.score ?? 'Not submitted'}</p>
              </div>

              <div>
                <p className="text-neutral-500">Flags</p>
                <p>{result.flag_count}</p>
              </div>

              <div>
                <p className="text-neutral-500">Alerts</p>
                <p>{result.alert_count}</p>
              </div>

              <div>
                <p className="text-neutral-500">Started</p>
                <p>
                  {result.started_at
                    ? new Date(result.started_at).toLocaleString()
                    : 'Not started'}
                </p>
              </div>

              <div>
                <p className="text-neutral-500">Submitted</p>
                <p>
                  {result.submitted_at
                    ? new Date(result.submitted_at).toLocaleString()
                    : 'Not submitted'}
                </p>
              </div>
            </div>

            {token && (
              <RecordingPlayer
                token={token}
                sessionId={result.session_id}
              />
            )}
          </Card>
        ))}
      </div>
    </AppShell>
  )
}
