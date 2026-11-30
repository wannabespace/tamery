import { transcribe as runTranscribe } from '@tamery/ai/features'
import { DICTATION } from '@tamery/ai/limits'
import { dictationFor } from '@tamery/ai/models'
import { logProviderError } from '@tamery/ai/provider-error'
import { AiFeature } from '@tamery/ai/usage'
import { Effect, Schema } from 'effect'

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
      // WARN: The browser's File type does not survive the upload, so the handler checks the WAV header.
      audio: Schema.instanceOf(File).check(
        Schema.makeFilter((audio) => audio.size <= MAX_AUDIO_BYTES, {
          expected: `a recording of at most ${MAX_AUDIO_BYTES} bytes`,
        })
      ),
      model: Schema.optional(Schema.String),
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
    const { keys, providers, telemetry } = context.payer
    const paidByTamery = keys.length === 0
    const dictation =
      paidByTamery && !providers.some(({ kind }) => kind === 'tamery')
        ? null
        : dictationFor(keys, input.model ?? null)
    if (!dictation) {
      return yield* Effect.fail(errors.NOT_SUPPORTED())
    }
    return yield* runTranscribe({
      audio: input.audio,
      dictation,
      signal,
      telemetry: telemetry(
        { feature: AiFeature.Dictation, userId: context.user.id },
        () => !paidByTamery
      ),
    }).pipe(
      Effect.catch((error) => {
        logProviderError('dictation', error)
        return Effect.fail(errors.INTERNAL_SERVER_ERROR())
      })
    )
  })
