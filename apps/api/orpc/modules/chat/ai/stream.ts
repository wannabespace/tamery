import { Effect } from 'effect'

import { ChatRpcs } from '~/modules/chat/rpcs'
import { StreamChat } from '~/modules/chat/rpcs/stream-chat'
import {
  aiPermissionsMiddleware,
  legacyCall,
  orpc,
  paidAiMiddleware,
} from '~/orpc'
import { legacyStream } from '~/orpc/lib/sync'
import { requirePermissionMiddleware } from '~/orpc/permissions'
import { Payer } from '~/rpc/context'

export const stream = orpc
  .use(aiPermissionsMiddleware)
  .use(requirePermissionMiddleware('ai.chat.use'))
  .input(StreamChat.payloadSchema)
  .use(paidAiMiddleware)
  .effect(function* streamHandler({ context, input }) {
    const handler = yield* ChatRpcs.accessHandler('StreamChat')
    return yield* legacyStream(handler(input, legacyCall)).pipe(
      Effect.provideService(Payer, context.payer)
    )
  })
