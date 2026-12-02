import { DICTATION } from '@tamery/ai/limits'
import { useMutation } from '@tanstack/react-query'
import { Effect } from 'effect'
import { useEffect, useState } from 'react'

import { dictationModelValue } from '~/core/user/ai-providers'
import { orpc } from '~/lib/orpc'
import { posthog } from '~/lib/posthog'

import { createRecorder } from './recorder'

const writeAscii = (view: DataView, offset: number, text: string) => {
  for (const [index, char] of [...text].entries()) {
    view.setUint8(offset + index, char.codePointAt(0) ?? 0)
  }
}

const SILENCE = 0.02

// WARN(engine): OpenRouter takes no WebM, the only audio Chromium records.
const toWav = Effect.fn(function* toWav(recording: Blob) {
  const decoded = yield* Effect.acquireUseRelease(
    Effect.sync(() => new AudioContext()),
    (context) =>
      Effect.promise(async () =>
        context.decodeAudioData(await recording.arrayBuffer())
      ),
    (context) => Effect.promise(() => context.close())
  )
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
  const rendered = yield* Effect.promise(() => offline.startRendering())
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
})

const transcribeRecording = Effect.fn(function* transcribeRecording(
  recording: Blob
) {
  const audio = yield* toWav(recording)
  if (!audio) {
    return ''
  }
  return yield* Effect.promise(() =>
    orpc.ai.transcribe.call({
      audio,
      model: dictationModelValue.get() ?? undefined,
    })
  )
})

export const useDictation = (onText: (text: string) => void) => {
  const [isRecording, setIsRecording] = useState(false)
  const transcribe = useMutation({
    meta: { event: 'ai_chat_dictated' },
    mutationFn: (recording: Blob) =>
      Effect.runPromise(transcribeRecording(recording)),
    onSuccess: (text) => {
      if (text) {
        onText(text)
      }
    },
  })
  // oxlint-disable-next-line react/hook-use-state -- created once, never set
  const [recorder] = useState(() =>
    createRecorder({
      onRecorded: transcribe.mutate,
      onRecording: setIsRecording,
    })
  )

  useEffect(() => recorder.cancel, [recorder])

  return {
    cancel: () => {
      if (isRecording) {
        posthog.capture('ai_chat_dictation_cancelled')
      }
      recorder.cancel()
    },
    isRecording,
    isTranscribing: transcribe.isPending,
    toggle: (via: 'button' | 'keyboard') =>
      recorder.toggle(() =>
        posthog.capture('ai_chat_dictation_started', { via })
      ),
  }
}
