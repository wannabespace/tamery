import { ChatRpcs, IsChatRunning } from '~/modules/chat/rpcs'
import { aiPermissionsMiddleware, legacyCall, orpc } from '~/orpc'

export const chatRunning = orpc
  .use(aiPermissionsMiddleware)
  .input(IsChatRunning.payloadSchema)
  .effect(function* chatRunningHandler({ input }) {
    const handler = yield* ChatRpcs.accessHandler('IsChatRunning')
    return yield* handler(input, legacyCall)
  })
