import { AI_QUERY_LIMITS } from '@tamery/ai/limits'
import { UpdateQuery } from '@tamery/api-contract/ai/update-query'
import { TranscribeDictation } from '@tamery/api-contract/chat/transcribe-dictation'
import { base64ToBytes } from '@tamery/shared/base64'
import { Effect, Predicate, Schema } from 'effect'

import type { LegacyAdapter } from '~/orpc/router'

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

export const imagesAsFiles: LegacyAdapter<typeof UpdateQueryWithFiles.Type> = {
  input: UpdateQueryWithFiles,
  toPayload: (input) =>
    Effect.promise(() =>
      Promise.all(
        input.images.map(async (image) => ({
          data: await image.bytes(),
          type: image.type,
        }))
      )
    ).pipe(Effect.map((images) => ({ ...input, images }))),
}

export const audioAsFile: LegacyAdapter<typeof AudioFile.Type> = {
  input: AudioFile,
  toPayload: ({ audio }) =>
    Effect.promise(() => audio.bytes()).pipe(
      Effect.andThen((bytes) =>
        Schema.decodeEffect(TranscribeDictation.payloadSchema)({ audio: bytes })
      )
    ),
}

export const attachmentAsBlob: LegacyAdapter<never> = {
  fromSuccess: (base64) =>
    Predicate.isString(base64) ? new Blob([base64ToBytes(base64)]) : base64,
}
