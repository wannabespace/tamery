import { DICTATION } from '@tamery/ai/limits'
import { Cause, Effect } from 'effect'

export interface ComposerNotice {
  description?: string
  title: string
}

interface Session {
  kept: boolean
  media: MediaRecorder | null
}

const stopRecording = (media: MediaRecorder) => {
  if (media.state === 'recording') {
    media.stop()
  }
}

const getUnusable = (error: unknown): ComposerNotice =>
  error instanceof DOMException && error.name === 'NotFoundError'
    ? {
        description: 'Connect a microphone, then try again.',
        title: 'No microphone found',
      }
    : {
        description: 'Allow microphone access for Tamery, then try again.',
        title: "Tamery can't use the microphone",
      }

export const createRecorder = ({
  onFailed,
  onRecorded,
  onRecording,
}: {
  onFailed: (notice: ComposerNotice) => void
  onRecorded: (recording: Blob) => void
  onRecording: (isRecording: boolean) => void
}) => {
  let session: Session | null = null

  const stop = () => {
    if (session?.media) {
      stopRecording(session.media)
    } else if (session) {
      session = null
      onRecording(false)
    }
  }

  // WARN(race): A toggle or cancel while the microphone is pending replaces the session, so the late stream is released unused.
  const start = Effect.fn(function* start(
    current: Session,
    onStart?: () => void
  ) {
    yield* Effect.acquireUseRelease(
      Effect.tryPromise({
        catch: (error) => error,
        try: () => navigator.mediaDevices.getUserMedia({ audio: true }),
      }),
      (stream) =>
        session === current
          ? Effect.callback<null>((resume) => {
              const media = new MediaRecorder(stream)
              const chunks: Blob[] = []
              const limit = setTimeout(
                () => stopRecording(media),
                DICTATION.seconds * 1000
              )
              media.addEventListener('dataavailable', (event) =>
                chunks.push(event.data)
              )
              media.addEventListener('stop', () => {
                clearTimeout(limit)
                session = null
                onRecording(false)
                if (current.kept) {
                  onRecorded(new Blob(chunks, { type: media.mimeType }))
                }
                resume(Effect.succeed(null))
              })
              media.start()
              current.media = media
              onStart?.()
            })
          : Effect.succeed(null),
      (stream) =>
        Effect.sync(() => {
          for (const track of stream.getTracks()) {
            track.stop()
          }
        })
    ).pipe(
      Effect.catchCause((cause) =>
        Effect.sync(() => {
          if (session === current) {
            session = null
            onRecording(false)
            onFailed(getUnusable(Cause.squash(cause)))
          }
        })
      )
    )
  })

  return {
    cancel: () => {
      if (session) {
        session.kept = false
      }
      stop()
    },
    toggle: (onStart?: () => void) => {
      if (session) {
        stop()
        return
      }
      const current: Session = { kept: true, media: null }
      session = current
      onRecording(true)
      void Effect.runPromise(start(current, onStart))
    },
  }
}
