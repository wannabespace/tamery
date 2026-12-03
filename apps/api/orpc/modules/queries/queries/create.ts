import { QueriesRpcs, CreateSavedQuery } from '~/modules/queries/rpcs'
import { authMiddleware, legacyCall, orpc } from '~/orpc'

export const create = orpc
  .use(authMiddleware)
  .input(CreateSavedQuery.payloadSchema)
  .effect(function* createHandler({ input }) {
    const handler = yield* QueriesRpcs.accessHandler('CreateSavedQuery')
    return yield* handler(input, legacyCall)
  })
