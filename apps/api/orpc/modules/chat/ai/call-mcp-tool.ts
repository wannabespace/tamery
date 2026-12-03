import { CallMcpTool, ChatRpcs } from '~/modules/chat/rpcs'
import { aiPermissionsMiddleware, legacyCall, orpc } from '~/orpc'
import { requirePermissionMiddleware } from '~/orpc/permissions'

export const callMcpTool = orpc
  .use(aiPermissionsMiddleware)
  .use(requirePermissionMiddleware('ai.chat.use'))
  .input(CallMcpTool.payloadSchema)
  .effect(function* callMcpToolHandler({ input }) {
    const handler = yield* ChatRpcs.accessHandler('CallMcpTool')
    return yield* handler(input, legacyCall)
  })
