import { transcribe } from '@tamery/ai/server/features'
import { dictationFor } from '@tamery/ai/server/models'
import { AiFeature } from '@tamery/ai/usage'
import { ChatRpcs } from '@tamery/api-contract/chat'
import { CurrentSession, Payer } from '@tamery/api-contract/context'
import { DictationNotSupported } from '@tamery/shared/errors/chat'
import { BadRequest, InternalError } from '@tamery/shared/errors/http'
import { Effect, Option } from 'effect'

import { withAbortSignal } from '~/platform/abort-signal'

export const transcribeDictationHandler = ChatRpcs.toLayerHandler(
  'TranscribeDictation',
  (input) =>
    Effect.gen(function* transcribeDictation() {
      const { user } = yield* CurrentSession
      const payer = yield* Payer
      const head = new TextDecoder().decode(input.audio.subarray(0, 12))
      if (!(head.startsWith('RIFF') && head.endsWith('WAVE'))) {
        return yield* new BadRequest({
          message: 'The recording is not a WAV file.',
        })
      }
      const audio = new File([new Uint8Array(input.audio)], 'recording.wav', {
        type: 'audio/wav',
      })
      const text = yield* withAbortSignal((signal) =>
        payer.answer(
          { feature: AiFeature.Dictation, userId: user.id },
          ({ key }, telemetry) => {
            const dictation = dictationFor(key)
            return (
              dictation && transcribe({ audio, dictation, signal, telemetry })
            )
          }
        )
      ).pipe(
        Effect.catchTag(['ProviderFailure', 'ProviderRefused'], () =>
          Effect.fail(
            new InternalError({ message: 'Dictation failed. Try again.' })
          )
        )
      )
      if (Option.isNone(text)) {
        return yield* new DictationNotSupported()
      }
      return text.value
    })
)
