import { ChatRpcs } from '~/modules/chat/rpcs'
import { CallMcpTool } from '~/modules/chat/rpcs/call-mcp-tool'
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
