import { transcribe as runTranscribe } from '@tamery/ai/features'
import { DICTATION } from '@tamery/ai/limits'
import { dictationFor } from '@tamery/ai/models'
import { logProviderError } from '@tamery/ai/provider-error'
import { AiFeature } from '@tamery/ai/usage'
import { Effect, Option, Schema } from 'effect'

import { aiPermissionsMiddleware, orpc, paidAiMiddleware } from '~/orpc'
import { requirePermissionMiddleware } from '~/orpc/permissions'

const WAV_HEADER_BYTES = 44
const MAX_AUDIO_BYTES =
  WAV_HEADER_BYTES + DICTATION.sampleRate * 2 * (DICTATION.seconds + 1)

export const transcribe = orpc
  .use(aiPermissionsMiddleware)
  .use(requirePermissionMiddleware('ai.chat.use'))
  .input(
    Schema.Struct({
      // WARN(engine): The browser's File type does not survive the upload, so the handler checks the WAV header.
      audio: Schema.instanceOf(File).check(
        Schema.makeFilter((audio) => audio.size <= MAX_AUDIO_BYTES, {
          expected: `a recording of at most ${MAX_AUDIO_BYTES} bytes`,
        })
      ),
    })
  )
  .use(paidAiMiddleware)
  .errors({
    BAD_REQUEST: { message: 'The recording is not a WAV file.' },
    INTERNAL_SERVER_ERROR: { message: 'Dictation failed. Try again.' },
    NOT_SUPPORTED: {
      message:
        "Dictation needs a Google, OpenAI or OpenRouter key: Anthropic's models take no audio.",
    },
  })
  .effect(function* transcribeHandler({ context, errors, input, signal }) {
    const head = new TextDecoder().decode(
      yield* Effect.promise(() => input.audio.slice(0, 12).arrayBuffer())
    )
    if (!(head.startsWith('RIFF') && head.endsWith('WAVE'))) {
      return yield* Effect.fail(errors.BAD_REQUEST())
    }
    const text = yield* context.payer
      .answer(
        { feature: AiFeature.Dictation, userId: context.user.id },
        ({ key }, telemetry) => {
          const dictation = dictationFor(key)
          return (
            dictation &&
            runTranscribe({ audio: input.audio, dictation, signal, telemetry })
          )
        }
      )
      .pipe(
        Effect.catchTag(['ProviderFailure', 'ProviderRefused'], (error) =>
          Effect.andThen(
            logProviderError('dictation', error),
            Effect.fail(errors.INTERNAL_SERVER_ERROR())
          )
        )
      )
    if (Option.isNone(text)) {
      return yield* Effect.fail(errors.NOT_SUPPORTED())
    }
    return text.value
  })
