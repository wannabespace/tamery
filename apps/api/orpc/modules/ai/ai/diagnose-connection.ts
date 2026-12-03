import { AiRpcs, DiagnoseConnection } from '~/modules/ai/rpcs'
import { authMiddleware, legacyCall, orpc, rateLimitMiddleware } from '~/orpc'

export const diagnoseConnection = orpc
  .use(authMiddleware)
  .use(rateLimitMiddleware(DiagnoseConnection))
  .input(DiagnoseConnection.payloadSchema)
  .effect(function* diagnoseConnectionHandler({ input }) {
    const handler = yield* AiRpcs.accessHandler('DiagnoseConnection')
    return yield* handler(input, legacyCall)
  })
