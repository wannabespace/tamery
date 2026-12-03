import { QueriesRpcs, QueriesCreatePayload } from '~/modules/queries/rpcs'
import { authMiddleware, legacyCall, orpc } from '~/orpc'

export const create = orpc
  .use(authMiddleware)
  .input(QueriesCreatePayload)
  .effect(function* createHandler({ input }) {
    const handler = yield* QueriesRpcs.accessHandler('CreateSavedQuery')
    return yield* handler(input, legacyCall)
  })
