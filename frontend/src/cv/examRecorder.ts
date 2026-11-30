// Records the exam camera so it can be uploaded for the teacher to review.

// The backend rejects uploads over 50 MB and keeps one recording per attempt.
export const MAX_RECORDING_BYTES = 49 * 1024 * 1024
const TARGET_BYTES = 40 * 1024 * 1024
const MIN_BITS_PER_SECOND = 50_000
const MAX_BITS_PER_SECOND = 500_000

export interface ExamRecorder {
  // Stops recording and returns the video, or null if nothing was captured.
  stop: () => Promise<Blob | null>
}

// Longer exams get a lower quality so the video still fits.
export function bitrateFor(seconds: number): number {
  const bitrate = Math.floor((TARGET_BYTES * 8) / Math.max(seconds, 1))
  return Math.min(MAX_BITS_PER_SECOND, Math.max(MIN_BITS_PER_SECOND, bitrate))
}

// Returns null if this browser can't record a format the backend accepts.
export function startRecording(stream: MediaStream, expectedSeconds: number): ExamRecorder | null {
  if (typeof MediaRecorder === 'undefined') return null

  const mimeType = ['video/webm', 'video/mp4'].find((type) => MediaRecorder.isTypeSupported(type))
  if (!mimeType) return null

  const chunks: Blob[] = []
  let size = 0
  let isFull = false
  let recorder: MediaRecorder
  let stopped: Promise<void>

  try {
    recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: bitrateFor(expectedSeconds) })
    // Listen from the start: the recorder also stops by itself when the camera is turned off.
    stopped = new Promise((resolve) => recorder.addEventListener('stop', () => resolve()))

    recorder.addEventListener('dataavailable', ({ data }) => {
      if (isFull || data.size === 0) return

      // Keep what already fits, so there is still something to upload.
      if (size + data.size > MAX_RECORDING_BYTES) {
        isFull = true
        if (recorder.state !== 'inactive') recorder.stop()
        return
      }

      chunks.push(data)
      size += data.size
    })

    recorder.start(1000)
  } catch {
    return null
  }

  return {
    async stop() {
      if (recorder.state !== 'inactive') recorder.stop()
      await stopped
      // The plain type matters: the backend rejects "video/webm;codecs=vp8".
      return chunks.length > 0 ? new Blob(chunks, { type: mimeType }) : null
    },
  }
}
