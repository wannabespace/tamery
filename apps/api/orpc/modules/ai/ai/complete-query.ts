import { completeQuery as handler } from '~/modules/ai/routers/ai/complete-query'
import { CompleteQueryPayload } from '~/modules/ai/rpcs'
import { permissionsMiddleware, orpc } from '~/orpc'

export const completeQuery = orpc
  .use(permissionsMiddleware)
  .input(CompleteQueryPayload)
  .effect(function* completeQueryHandler({ input }) {
    return yield* handler(input)
  })
