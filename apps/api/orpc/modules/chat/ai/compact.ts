import { Effect } from 'effect'

import { ChatRpcs, CompactChat } from '~/modules/chat/rpcs'
import {
  aiPermissionsMiddleware,
  legacyCall,
  orpc,
  paidAiMiddleware,
} from '~/orpc'
import { requirePermissionMiddleware } from '~/orpc/permissions'
import { Payer } from '~/rpc/context'

export const compact = orpc
  .use(aiPermissionsMiddleware)
  .use(requirePermissionMiddleware('ai.chat.use'))
  .use(paidAiMiddleware)
  .input(CompactChat.payloadSchema)
  .effect(function* compactHandler({ context, input }) {
    const handler = yield* ChatRpcs.accessHandler('CompactChat')
    return yield* handler(input, legacyCall).pipe(
      Effect.provideService(Payer, context.payer)
    )
  })
