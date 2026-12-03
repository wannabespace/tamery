import { QueriesRpcs, UpdateSavedQuery } from '~/modules/queries/rpcs'
import { authMiddleware, legacyCall, orpc } from '~/orpc'

export const update = orpc
  .use(authMiddleware)
  .input(UpdateSavedQuery.payloadSchema)
  .effect(function* updateHandler({ input }) {
    const handler = yield* QueriesRpcs.accessHandler('UpdateSavedQuery')
    return yield* handler(input, legacyCall)
  })
