import { Effect } from 'effect'

import { ChatRpcs, StreamChat } from '~/modules/chat/rpcs'
import {
  aiPermissionsMiddleware,
  legacyCall,
  orpc,
  paidAiMiddleware,
} from '~/orpc'
import { toLegacyStream } from '~/orpc/lib/sync'
import { requirePermissionMiddleware } from '~/orpc/permissions'
import { Payer } from '~/rpc/context'

export const stream = orpc
  .use(aiPermissionsMiddleware)
  .use(requirePermissionMiddleware('ai.chat.use'))
  .input(StreamChat.payloadSchema)
  .use(paidAiMiddleware)
  .effect(function* streamHandler({ context, input }) {
    const handler = yield* ChatRpcs.accessHandler('StreamChat')
    return yield* toLegacyStream(handler(input, legacyCall)).pipe(
      Effect.provideService(Payer, context.payer)
    )
  })
