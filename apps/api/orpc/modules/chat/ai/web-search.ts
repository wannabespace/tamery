import { Effect } from 'effect'

import { ChatRpcs } from '~/modules/chat/rpcs'
import { SearchWeb } from '~/modules/chat/rpcs/search-web'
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
  .input(SearchWeb.payloadSchema)
  .use(paidAiMiddleware)
  .effect(function* webSearchHandler({ context, input }) {
    const handler = yield* ChatRpcs.accessHandler('SearchWeb')
    return yield* handler(input, legacyCall).pipe(
      Effect.provideService(Payer, context.payer)
    )
  })
