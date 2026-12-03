import { McpServersRpcs } from '~/modules/mcp-servers/rpcs'
import { ConnectMcpServer } from '~/modules/mcp-servers/rpcs/connect-mcp-server'
import { authMiddleware, legacyCall, orpc, rateLimitMiddleware } from '~/orpc'

export const connect = orpc
  .use(authMiddleware)
  .use(rateLimitMiddleware(ConnectMcpServer))
  .input(ConnectMcpServer.payloadSchema)
  .effect(function* connectHandler({ input }) {
    const handler = yield* McpServersRpcs.accessHandler('ConnectMcpServer')
    return yield* handler(input, legacyCall)
  })
