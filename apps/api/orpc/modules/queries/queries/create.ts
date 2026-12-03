import { QueriesRpcs } from '~/modules/queries/rpcs'
import { CreateSavedQuery } from '~/modules/queries/rpcs/create-saved-query'
import { authMiddleware, legacyCall, orpc } from '~/orpc'

export const create = orpc
  .use(authMiddleware)
  .input(CreateSavedQuery.payloadSchema)
  .effect(function* createHandler({ input }) {
    const handler = yield* QueriesRpcs.accessHandler('CreateSavedQuery')
    return yield* handler(input, legacyCall)
  })
