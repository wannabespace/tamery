import { McpServersRpcs, McpServersIdPayload } from '~/modules/mcp-servers/rpcs'
import { authMiddleware, legacyCall, orpc } from '~/orpc'

export const connect = orpc
  .use(authMiddleware)
  .input(McpServersIdPayload)
  .effect(function* connectHandler({ input }) {
    const handler = yield* McpServersRpcs.accessHandler('ConnectMcpServer')
    return yield* handler(input, legacyCall)
  })
