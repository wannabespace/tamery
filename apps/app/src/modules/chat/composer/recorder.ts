import { DICTATION } from '@tamery/ai/limits'
import { Cause, Effect } from 'effect'
import { toast } from 'sonner'

interface Session {
  kept: boolean
  media: MediaRecorder | null
}

const stopRecording = (media: MediaRecorder) => {
  if (media.state === 'recording') {
    media.stop()
  }
}

const toastUnusable = (error: unknown) =>
  Effect.sync(() => {
    const isMissing =
      error instanceof DOMException && error.name === 'NotFoundError'
    toast.error(
      isMissing ? 'No microphone found' : "Tamery can't use the microphone",
      {
        description: isMissing
          ? 'Connect a microphone, then try again.'
          : 'Allow microphone access for Tamery, then try again.',
      }
    )
  })

export const createRecorder = ({
  onRecorded,
  onRecording,
}: {
  onRecorded: (recording: Blob) => void
  onRecording: (isRecording: boolean) => void
}) => {
  let session: Session | null = null

  const stop = () => {
    if (session?.media) {
      stopRecording(session.media)
    } else {
      session = null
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
              onRecording(true)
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
      Effect.catchCause((cause) => {
        if (session === current) {
          session = null
        }
        return toastUnusable(Cause.squash(cause))
      })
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
        return false
      }
      const current: Session = { kept: true, media: null }
      session = current
      void Effect.runPromise(start(current, onStart))
      return true
    },
  }
}
