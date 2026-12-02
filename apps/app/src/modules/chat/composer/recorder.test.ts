import { beforeEach, expect, mock, test } from 'bun:test'

const toastError = mock()
mock.module('sonner', () => ({ toast: { error: toastError } }))

const { createRecorder } = await import('./recorder')

let recorders: FakeRecorder[] = []
let pending: ((stream: MediaStream) => void)[] = []
let stoppedTracks = 0

class FakeRecorder extends EventTarget {
  mimeType = 'audio/webm'
  state = 'inactive'
  constructor() {
    super()
    recorders.push(this)
  }
  start() {
    this.state = 'recording'
  }
  stop() {
    this.state = 'inactive'
    this.dispatchEvent(new Event('stop'))
  }
}

const resolveStream = () =>
  pending.shift()?.({
    getTracks: () => [
      {
        stop: () => {
          stoppedTracks += 1
        },
      },
    ],
  } as unknown as MediaStream)

const flush = () => Bun.sleep(0)

beforeEach(() => {
  recorders = []
  pending = []
  stoppedTracks = 0
  Object.defineProperty(globalThis.navigator, 'mediaDevices', {
    configurable: true,
    value: {
      getUserMedia: () => {
        const { promise, resolve } = Promise.withResolvers<MediaStream>()
        pending.push(resolve)
        return promise
      },
    },
  })
  globalThis.MediaRecorder = FakeRecorder as unknown as typeof MediaRecorder
})

const setup = () => {
  const onRecorded = mock()
  const onRecording = mock()
  return {
    onRecorded,
    onRecording,
    recorder: createRecorder({ onRecorded, onRecording }),
  }
}

test('records and hands over the audio on the second toggle', async () => {
  const { onRecorded, onRecording, recorder } = setup()
  expect(recorder.toggle()).toBe(true)
  resolveStream()
  await flush()
  expect(onRecording).toHaveBeenLastCalledWith(true)
  expect(recorder.toggle()).toBe(false)
  expect(onRecording).toHaveBeenLastCalledWith(false)
  expect(onRecorded).toHaveBeenCalledTimes(1)
  expect(stoppedTracks).toBe(1)
})

test('a second toggle while the microphone is pending starts nothing', async () => {
  const { onRecorded, onRecording, recorder } = setup()
  recorder.toggle()
  expect(recorder.toggle()).toBe(false)
  expect(pending).toHaveLength(1)
  resolveStream()
  await flush()
  expect(recorders).toHaveLength(0)
  expect(stoppedTracks).toBe(1)
  expect(onRecording).not.toHaveBeenCalled()
  expect(onRecorded).not.toHaveBeenCalled()
})

test('cancelling while the microphone is pending releases it on arrival', async () => {
  const { onRecorded, onRecording, recorder } = setup()
  recorder.toggle()
  recorder.cancel()
  resolveStream()
  await flush()
  expect(recorders).toHaveLength(0)
  expect(stoppedTracks).toBe(1)
  expect(onRecording).not.toHaveBeenCalled()
  expect(onRecorded).not.toHaveBeenCalled()
})

test('a toggle after a dropped start begins a new recording', async () => {
  const { onRecording, recorder } = setup()
  recorder.toggle()
  recorder.toggle()
  expect(recorder.toggle()).toBe(true)
  resolveStream()
  resolveStream()
  await flush()
  expect(recorders).toHaveLength(1)
  expect(onRecording).toHaveBeenCalledTimes(1)
})

test('cancelling a recording drops its audio', async () => {
  const { onRecorded, onRecording, recorder } = setup()
  recorder.toggle()
  resolveStream()
  await flush()
  recorder.cancel()
  expect(onRecording).toHaveBeenLastCalledWith(false)
  expect(onRecorded).not.toHaveBeenCalled()
  expect(stoppedTracks).toBe(1)
})

test('no microphone says so instead of asking for access', async () => {
  const { onRecording, recorder } = setup()
  Object.defineProperty(globalThis.navigator, 'mediaDevices', {
    configurable: true,
    value: {
      getUserMedia: () => Promise.reject(new DOMException('', 'NotFoundError')),
    },
  })
  const onStart = mock()
  recorder.toggle(onStart)
  await flush()
  expect(onRecording).not.toHaveBeenCalled()
  expect(onStart).not.toHaveBeenCalled()
  expect(toastError).toHaveBeenLastCalledWith('No microphone found', {
    description: 'Connect a microphone, then try again.',
  })
  expect(recorder.toggle()).toBe(true)
})

test('a start counts only once the recording runs', async () => {
  const { recorder } = setup()
  const onStart = mock()
  recorder.toggle(onStart)
  expect(onStart).not.toHaveBeenCalled()
  resolveStream()
  await flush()
  expect(onStart).toHaveBeenCalledTimes(1)
})

test('a recorder that fails to start releases the microphone and allows a new start', async () => {
  const { onRecording, recorder } = setup()
  globalThis.MediaRecorder = class {
    constructor() {
      throw new DOMException('', 'NotSupportedError')
    }
  } as unknown as typeof MediaRecorder
  recorder.toggle()
  resolveStream()
  await flush()
  expect(stoppedTracks).toBe(1)
  expect(onRecording).not.toHaveBeenCalled()
  expect(recorder.toggle()).toBe(true)
})
