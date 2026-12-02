import { DICTATION } from '@tamery/ai/limits'
import { useMutation } from '@tanstack/react-query'
import { useEffect, useState } from 'react'

import { dictationModelValue } from '~/core/user/ai-providers'
import { orpc } from '~/lib/orpc'
import { posthog } from '~/lib/posthog'

import type { ComposerNotice } from './recorder'
import { createRecorder } from './recorder'

const writeAscii = (view: DataView, offset: number, text: string) => {
  for (const [index, char] of [...text].entries()) {
    view.setUint8(offset + index, char.codePointAt(0) ?? 0)
  }
}

const SILENCE = 0.02

// WARN(engine): OpenRouter takes no WebM, the only audio Chromium records.
const toWav = async (recording: Blob) => {
  const context = new AudioContext()
  const decoded = await context
    .decodeAudioData(await recording.arrayBuffer())
    .finally(() => context.close())
  const rate = DICTATION.sampleRate
  const offline = new OfflineAudioContext(
    1,
    Math.ceil(decoded.duration * rate),
    rate
  )
  const source = offline.createBufferSource()
  source.buffer = decoded
  source.connect(offline.destination)
  source.start()
  const rendered = await offline.startRendering()
  const samples = rendered.getChannelData(0)
  if (!samples.some((sample) => Math.abs(sample) > SILENCE)) {
    return null
  }

  const view = new DataView(new ArrayBuffer(44 + samples.length * 2))
  writeAscii(view, 0, 'RIFF')
  view.setUint32(4, 36 + samples.length * 2, true)
  writeAscii(view, 8, 'WAVEfmt ')
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true)
  view.setUint16(22, 1, true)
  view.setUint32(24, rate, true)
  view.setUint32(28, rate * 2, true)
  view.setUint16(32, 2, true)
  view.setUint16(34, 16, true)
  writeAscii(view, 36, 'data')
  view.setUint32(40, samples.length * 2, true)
  for (const [index, sample] of samples.entries()) {
    view.setInt16(
      44 + index * 2,
      Math.max(-1, Math.min(1, sample)) * 0x7f_ff,
      true
    )
  }
  return new File([view], 'dictation.wav', { type: 'audio/wav' })
}

const transcribeRecording = async (recording: Blob) => {
  const audio = await toWav(recording)
  return audio
    ? orpc.ai.transcribe.call({
        audio,
        model: dictationModelValue.get() ?? undefined,
      })
    : ''
}

// WARN(contract): The recorder keeps the first render's callbacks, so they may only call state setters and refs.
export const useDictation = ({
  onFailed,
  onText,
}: {
  onFailed: (notice: ComposerNotice) => void
  onText: (text: string) => void
}) => {
  const [isRecording, setIsRecording] = useState(false)
  const transcribe = useMutation({
    meta: { event: 'ai_chat_dictated' },
    mutationFn: transcribeRecording,
  })
  // oxlint-disable-next-line react/hook-use-state -- created once, never set
  const [recorder] = useState(() =>
    createRecorder({
      onFailed,
      onRecorded: (recording) =>
        transcribe.mutate(recording, {
          onError: () =>
            onFailed({
              description: 'Try again, or type your message.',
              title: "Couldn't turn the recording into text",
            }),
          onSuccess: (text) =>
            text
              ? onText(text)
              : onFailed({
                  description: 'Speak a little louder, then try again.',
                  title: 'Heard nothing in the recording',
                }),
        }),
      onRecording: setIsRecording,
    })
  )

  useEffect(() => recorder.cancel, [recorder])

  return {
    cancel: () => {
      if (isRecording || transcribe.isPending) {
        posthog.capture('ai_chat_dictation_cancelled', {
          stage: isRecording ? 'recording' : 'transcribing',
        })
      }
      recorder.cancel()
      transcribe.reset()
    },
    isRecording,
    isTranscribing: transcribe.isPending,
    toggle: (via: 'button' | 'keyboard') =>
      recorder.toggle(() =>
        posthog.capture('ai_chat_dictation_started', { via })
      ),
  }
}
