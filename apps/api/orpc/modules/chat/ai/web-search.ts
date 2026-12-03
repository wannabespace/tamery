import { Effect } from 'effect'

import { AiWebSearchPayload, ChatRpcs } from '~/modules/chat/rpcs'
import {
  aiPermissionsMiddleware,
  legacyCall,
  orpc,
  paidAiMiddleware,
} from '~/orpc'
import { requirePermissionMiddleware } from '~/orpc/permissions'
import { Payer } from '~/rpc/context'

export const webSearch = orpc
  .use(aiPermissionsMiddleware)
  .use(requirePermissionMiddleware('ai.chat.use'))
  .input(AiWebSearchPayload)
  .use(paidAiMiddleware)
  .effect(function* webSearchHandler({ context, input }) {
    const handler = yield* ChatRpcs.accessHandler('SearchWeb')
    return yield* handler(input, legacyCall).pipe(
      Effect.provideService(Payer, context.payer)
    )
  })
