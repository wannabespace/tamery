import { AI_QUERY_LIMITS } from '@tamery/ai/limits'
import { UpdateQuery } from '@tamery/api-contract/ai/update-query'
import { TranscribeDictation } from '@tamery/api-contract/chat/transcribe-dictation'
import { base64ToBytes } from '@tamery/shared/crypto/base64'
import { Effect, Schema } from 'effect'

import { adapt } from '~/orpc-deprecated/router'
import type { LegacyRoute } from '~/orpc-deprecated/router'

const UpdateQueryWithFiles = Schema.Struct({
  ...UpdateQuery.payloadSchema.fields,
  images: Schema.Array(
    Schema.instanceOf(File).check(
      Schema.makeFilter(
        (image) =>
          image.type.startsWith('image/') &&
          image.size <= AI_QUERY_LIMITS.imageBytes,
        {
          expected: `an image of at most ${AI_QUERY_LIMITS.imageBytes} bytes`,
        }
      )
    )
  ).check(Schema.isMaxLength(AI_QUERY_LIMITS.images)),
})

const AudioFile = Schema.Struct({ audio: Schema.instanceOf(File) })

export const imagesAsFiles = (legacy: LegacyRoute<'UpdateQuery', true>) =>
  adapt(legacy, UpdateQueryWithFiles, (input) =>
    Effect.forEach(
      input.images,
      (image) =>
        Effect.tryPromise(() => image.bytes()).pipe(
          Effect.map((data) => ({ data, type: image.type }))
        ),
      { concurrency: 'unbounded' }
    ).pipe(Effect.map((images) => ({ ...input, images })))
  )

export const audioAsFile = (legacy: LegacyRoute<'TranscribeDictation', true>) =>
  adapt(legacy, AudioFile, ({ audio }) =>
    Effect.tryPromise(() => audio.bytes()).pipe(
      Effect.andThen((bytes) =>
        Schema.decodeEffect(TranscribeDictation.payloadSchema)({ audio: bytes })
      )
    )
  )

export const attachmentAsBlob = (
  legacy: LegacyRoute<'GetChatAttachment', true>
) => ({
  ...legacy,
  fromSuccess: (base64: string) => new Blob([base64ToBytes(base64)]),
})
