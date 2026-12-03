import { diagnoseConnection as handler } from '~/modules/ai/routers/ai/diagnose-connection'
import { DiagnoseConnectionPayload } from '~/modules/ai/rpcs'
import { authMiddleware, orpc } from '~/orpc'

export const diagnoseConnection = orpc
  .use(authMiddleware)
  .input(DiagnoseConnectionPayload)
  .effect(function* diagnoseConnectionHandler({ input }) {
    return yield* handler(input)
  })
