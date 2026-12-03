import { Effect } from 'effect'

import { ChatRpcs } from '~/modules/chat/rpcs'
import { JudgeStatement } from '~/modules/chat/rpcs/judge-statement'
import {
  aiPermissionsMiddleware,
  legacyCall,
  orpc,
  paidAiMiddleware,
  rateLimitMiddleware,
} from '~/orpc'
import { requirePermissionMiddleware } from '~/orpc/permissions'
import { Payer } from '~/rpc/context'

export const judgeStatement = orpc
  .use(aiPermissionsMiddleware)
  .use(requirePermissionMiddleware('ai.chat.use'))
  .use(rateLimitMiddleware(JudgeStatement))
  .use(paidAiMiddleware)
  .input(JudgeStatement.payloadSchema)
  .effect(function* judgeStatementHandler({ context, input }) {
    const handler = yield* ChatRpcs.accessHandler('JudgeStatement')
    return yield* handler(input, legacyCall).pipe(
      Effect.provideService(Payer, context.payer)
    )
  })
