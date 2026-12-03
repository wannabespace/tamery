import { QueriesRpcs, QueriesRemovePayload } from '~/modules/queries/rpcs'
import { authMiddleware, legacyCall, orpc } from '~/orpc'

export const remove = orpc
  .use(authMiddleware)
  .input(QueriesRemovePayload)
  .effect(function* removeHandler({ input }) {
    const handler = yield* QueriesRpcs.accessHandler('RemoveSavedQuery')
    return yield* handler(input, legacyCall)
  })
