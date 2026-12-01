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

  const start = async () => {
    const current: { kept: boolean; media?: MediaRecorder } = { kept: true }
    session = current
    const stream = await navigator.mediaDevices
      .getUserMedia({ audio: true })
      .catch(() => null)
    if (session !== current) {
      for (const track of stream?.getTracks() ?? []) {
        track.stop()
      }
      return
    }
    if (!stream) {
      session = null
      toast.error("Tamery can't use the microphone", {
        description: 'Allow microphone access for Tamery, then try again.',
      })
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
  }

  return {
    cancel: () => {
      if (session) {
        session.kept = false
      }
      stop()
    },
    toggle: () => {
      if (session) {
        stop()
        return false
      }
      void start()
      return true
    },
  }
}
