import { DICTATION } from '@tamery/ai/limits'
import { toast } from 'sonner'

const stopRecording = (media: MediaRecorder) => {
  if (media.state === 'recording') {
    media.stop()
  }
}

export const createRecorder = ({
  onRecorded,
  onRecording,
}: {
  onRecorded: (recording: Blob) => void
  onRecording: (isRecording: boolean) => void
}) => {
  let session: { kept: boolean; media?: MediaRecorder } | null = null

  const stop = () => {
    if (session?.media) {
      stopRecording(session.media)
    } else {
      session = null
    }
  }

  const start = async (onStart?: () => void) => {
    const current: { kept: boolean; media?: MediaRecorder } = { kept: true }
    session = current
    let isMissing = false
    const stream = await navigator.mediaDevices
      .getUserMedia({ audio: true })
      .catch((error: unknown) => {
        isMissing =
          error instanceof DOMException && error.name === 'NotFoundError'
        return null
      })
    if (session !== current) {
      for (const track of stream?.getTracks() ?? []) {
        track.stop()
      }
      return
    }
    if (!stream) {
      session = null
      toast.error(
        isMissing ? 'No microphone found' : "Tamery can't use the microphone",
        {
          description: isMissing
            ? 'Connect a microphone, then try again.'
            : 'Allow microphone access for Tamery, then try again.',
        }
      )
      return
    }
    const media = new MediaRecorder(stream)
    const chunks: Blob[] = []
    const limit = setTimeout(
      () => stopRecording(media),
      DICTATION.seconds * 1000
    )
    media.addEventListener('dataavailable', (event) => chunks.push(event.data))
    media.addEventListener('stop', () => {
      clearTimeout(limit)
      for (const track of stream.getTracks()) {
        track.stop()
      }
      session = null
      onRecording(false)
      if (current.kept) {
        onRecorded(new Blob(chunks, { type: media.mimeType }))
      }
    })
    current.media = media
    media.start()
    onRecording(true)
    onStart?.()
  }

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
      void start(onStart)
      return true
    },
  }
}
