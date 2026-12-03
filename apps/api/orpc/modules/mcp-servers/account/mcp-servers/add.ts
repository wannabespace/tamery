import { McpServersRpcs, AddMcpServer } from '~/modules/mcp-servers/rpcs'
import { authMiddleware, legacyCall, orpc, rateLimitMiddleware } from '~/orpc'

export const add = orpc
  .use(authMiddleware)
  .use(rateLimitMiddleware(AddMcpServer))
  .input(AddMcpServer.payloadSchema)
  .effect(function* addHandler({ input }) {
    const handler = yield* McpServersRpcs.accessHandler('AddMcpServer')
    return yield* handler(input, legacyCall)
  })
