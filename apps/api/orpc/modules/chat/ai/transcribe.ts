import { Effect, Schema } from 'effect'

import { ChatRpcs } from '~/modules/chat/rpcs'
import { TranscribeDictation } from '~/modules/chat/rpcs/transcribe-dictation'
import {
  aiPermissionsMiddleware,
  legacyCall,
  orpc,
  paidAiMiddleware,
} from '~/orpc'
import { requirePermissionMiddleware } from '~/orpc/permissions'
import { Payer } from '~/rpc/context'

export const transcribe = orpc
  .use(aiPermissionsMiddleware)
  .use(requirePermissionMiddleware('ai.chat.use'))
  .input(Schema.Struct({ audio: Schema.instanceOf(File) }))
  .use(paidAiMiddleware)
  .effect(function* transcribeHandler({ context, input }) {
    const handler = yield* ChatRpcs.accessHandler('TranscribeDictation')
    const audio = yield* Effect.promise(() => input.audio.bytes())
    const payload = yield* Schema.decodeEffect(
      TranscribeDictation.payloadSchema
    )({ audio })
    return yield* handler(payload, legacyCall).pipe(
      Effect.provideService(Payer, context.payer)
    )
  })
