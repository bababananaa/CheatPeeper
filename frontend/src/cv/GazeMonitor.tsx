import { useEffect, useRef } from 'react'
import { FaceLandmarker, FilesetResolver } from '@mediapipe/tasks-vision'

const L_IRIS  = 468, R_IRIS  = 473
const L_EYE_L = 33,  L_EYE_R = 133
const L_EYE_T = 159, L_EYE_B = 145
const H_LOW   = 0.38, H_HIGH = 0.62, V_LOW = 0.32
const AWAY_MS = 2000

export type GazeDirection = 'left' | 'right' | 'down' | 'away' | 'center'

interface Props {
  token: string
  examSessionId: number
  onError?: (message: string) => void
  onStream?: (stream: MediaStream) => void
}

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000'

export default function GazeMonitor({ token, examSessionId, onError, onStream }: Props) {
  const videoRef  = useRef<HTMLVideoElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)

  // Keep the callback in a ref so a parent re-render (like a ticking timer)
  // doesn't tear down and restart the camera.
  const onErrorRef = useRef(onError)
  onErrorRef.current = onError
  const onStreamRef = useRef(onStream)
  onStreamRef.current = onStream

  useEffect(() => {
    let landmarker: FaceLandmarker | undefined
    let stream: MediaStream | undefined
    let raf = 0
    let awayStart: number | null = null
    let flagged = false
    let cancelled = false

    async function init() {
      const vision = await FilesetResolver.forVisionTasks(
        'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@latest/wasm'
      )
      landmarker = await FaceLandmarker.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath: 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task',
          delegate: 'GPU',
        },
        runningMode: 'VIDEO',
        numFaces: 1,
        outputFaceBlendshapes: false,
      })

      stream = await navigator.mediaDevices.getUserMedia({ video: { width: 1280, height: 720 } })
      // The screen may have closed while the model or camera was still loading.
      if (cancelled) {
        stream.getTracks().forEach((track) => track.stop())
        return
      }
      onStreamRef.current?.(stream)
      const video  = videoRef.current!
      video.srcObject = stream
      await video.play()

      const canvas  = canvasRef.current!
      canvas.width  = video.videoWidth
      canvas.height = video.videoHeight

      loop()
    }

    function loop() {
      if (!landmarker) return

      const video  = videoRef.current!
      const canvas = canvasRef.current!
      const ctx    = canvas.getContext('2d')!
      const result = landmarker.detectForVideo(video, performance.now())
      const lms    = result.faceLandmarks[0]

      ctx.drawImage(video, 0, 0)

      let direction: GazeDirection

      if (!lms) {
        direction = 'away'
        drawBanner(ctx, canvas.width, 'NO FACE DETECTED', '#ef4444')
      } else {
        direction = getGaze(lms)
        const ok  = direction === 'center'
        drawBox(ctx, lms, canvas.width, canvas.height, ok)
        drawIrises(ctx, lms, canvas.width, canvas.height)
        drawBanner(ctx, canvas.width,
          ok ? '✓ LOOKING AT SCREEN' : `✗ LOOKING ${direction.toUpperCase()}`,
          ok ? '#22c55e' : '#ef4444'
        )
      }

      const now = Date.now()
      if (direction !== 'center') {
        if (awayStart === null) { awayStart = now; flagged = false }
        else if (!flagged && now - awayStart >= AWAY_MS) {
          flagged = true
          sendFlag(direction, now - awayStart)
        }
      } else {
        awayStart = null
        flagged   = false
      }

      raf = requestAnimationFrame(loop)
    }

    function sendFlag(direction: GazeDirection, durationMs: number) {
      fetch(`${API_URL}/gaze/flag`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          exam_session_id: examSessionId,
          direction,
          duration_ms: durationMs,
          flagged_at: new Date().toISOString(),
        }),
      }).catch(console.error)
    }

    init().catch((error: unknown) => {
      const message =
        error instanceof Error && error.name === 'NotAllowedError'
          ? 'Camera access was blocked. Allow the camera to enable gaze monitoring.'
          : 'Gaze monitoring could not start on this device.'
      onErrorRef.current?.(message)
    })

    return () => {
      cancelled = true
      cancelAnimationFrame(raf)
      landmarker?.close()
      stream?.getTracks().forEach((track) => track.stop())
    }
  }, [token, examSessionId])

  return (
    <div style={{ position: 'relative' }}>
      <video ref={videoRef} muted playsInline style={{ display: 'none' }} />
      <canvas ref={canvasRef} style={{ width: '100%', borderRadius: 8 }} />
    </div>
  )
}

type LM = { x: number; y: number; z: number }

function getGaze(lms: LM[]): GazeDirection {
  const eyeW   = lms[L_EYE_R].x - lms[L_EYE_L].x
  const hRatio = (lms[L_IRIS].x - lms[L_EYE_L].x) / eyeW
  const eyeH   = lms[L_EYE_B].y - lms[L_EYE_T].y
  const vRatio = (lms[L_IRIS].y - lms[L_EYE_T].y) / eyeH

  if (hRatio < H_LOW)  return 'left'
  if (hRatio > H_HIGH) return 'right'
  if (vRatio < V_LOW)  return 'down'
  return 'center'
}

function drawBox(ctx: CanvasRenderingContext2D, lms: LM[], w: number, h: number, ok: boolean) {
  const xs = lms.map(p => p.x * w), ys = lms.map(p => p.y * h)
  ctx.strokeStyle = ok ? '#22c55e' : '#ef4444'
  ctx.lineWidth   = 3
  ctx.strokeRect(Math.min(...xs), Math.min(...ys), Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys))
}

function drawIrises(ctx: CanvasRenderingContext2D, lms: LM[], w: number, h: number) {
  for (const idx of [L_IRIS, R_IRIS]) {
    ctx.beginPath()
    ctx.arc(lms[idx].x * w, lms[idx].y * h, 5, 0, Math.PI * 2)
    ctx.fillStyle = '#facc15'
    ctx.fill()
  }
}

function drawBanner(ctx: CanvasRenderingContext2D, w: number, text: string, color: string) {
  ctx.fillStyle = 'rgba(0,0,0,0.6)'
  ctx.fillRect(0, 0, w, 44)
  ctx.fillStyle = color
  ctx.font = 'bold 22px system-ui, sans-serif'
  ctx.fillText(text, 12, 30)
}
