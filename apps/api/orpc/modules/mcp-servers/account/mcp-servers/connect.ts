import { McpServersRpcs, ConnectMcpServer } from '~/modules/mcp-servers/rpcs'
import { authMiddleware, legacyCall, orpc } from '~/orpc'

export const connect = orpc
  .use(authMiddleware)
  .input(ConnectMcpServer.payloadSchema)
  .effect(function* connectHandler({ input }) {
    const handler = yield* McpServersRpcs.accessHandler('ConnectMcpServer')
    return yield* handler(input, legacyCall)
  })
