import { Effect } from 'effect'

import { ChatRpcs, JudgeStatement } from '~/modules/chat/rpcs'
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
  .use(
    rateLimitMiddleware({
      key: (context) => context.user.id,
      limit: 120,
      prefix: 'ai-judge-statement:',
      window: '1 hour',
    })
  )
  .use(paidAiMiddleware)
  .input(JudgeStatement.payloadSchema)
  .effect(function* judgeStatementHandler({ context, input }) {
    const handler = yield* ChatRpcs.accessHandler('JudgeStatement')
    return yield* handler(input, legacyCall).pipe(
      Effect.provideService(Payer, context.payer)
    )
  })
