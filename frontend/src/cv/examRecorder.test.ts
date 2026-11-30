import { afterEach, describe, expect, it, vi } from 'vitest'
import { bitrateFor, MAX_RECORDING_BYTES, startRecording } from './examRecorder.ts'

class FakeMediaRecorder extends EventTarget {
  static latest: FakeMediaRecorder
  static isTypeSupported = (type: string) => type === 'video/webm'
  state = 'inactive'

  constructor() {
    super()
    FakeMediaRecorder.latest = this
  }

  start() {
    this.state = 'recording'
  }

  stop() {
    this.state = 'inactive'
    this.dispatchEvent(new Event('stop'))
  }

  emit(data: { size: number } | Blob) {
    this.dispatchEvent(Object.assign(new Event('dataavailable'), { data }))
  }
}

const stream = {} as MediaStream

describe('examRecorder', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('returns the video with a type the backend accepts', async () => {
    vi.stubGlobal('MediaRecorder', FakeMediaRecorder)
    const recorder = startRecording(stream, 60)!
    FakeMediaRecorder.latest.emit(new Blob(['abc'], { type: 'video/webm;codecs=vp8' }))

    const video = await recorder.stop()

    expect(video?.type).toBe('video/webm')
    expect(video?.size).toBe(3)
  })

  it('still returns the video if the camera already stopped the recorder', async () => {
    vi.stubGlobal('MediaRecorder', FakeMediaRecorder)
    const recorder = startRecording(stream, 60)!
    FakeMediaRecorder.latest.emit(new Blob(['abc']))
    FakeMediaRecorder.latest.stop()

    expect((await recorder.stop())?.size).toBe(3)
  })

  it('stops before going over the upload limit', async () => {
    vi.stubGlobal('MediaRecorder', FakeMediaRecorder)
    const recorder = startRecording(stream, 60)!
    FakeMediaRecorder.latest.emit(new Blob(['abc']))
    FakeMediaRecorder.latest.emit({ size: MAX_RECORDING_BYTES })

    expect(FakeMediaRecorder.latest.state).toBe('inactive')
    expect((await recorder.stop())?.size).toBe(3)
  })

  it('returns null when the browser cannot record', () => {
    vi.stubGlobal('MediaRecorder', undefined)
    expect(startRecording(stream, 60)).toBeNull()
  })

  it('lowers the quality for longer exams, within limits', () => {
    expect(bitrateFor(60)).toBe(500_000)
    expect(bitrateFor(60 * 60)).toBeLessThan(100_000)
    expect(bitrateFor(10 * 60 * 60)).toBe(50_000)
  })
})
