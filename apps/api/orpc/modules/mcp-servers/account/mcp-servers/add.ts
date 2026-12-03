import { McpServersRpcs } from '~/modules/mcp-servers/rpcs'
import { AddMcpServer } from '~/modules/mcp-servers/rpcs/add-mcp-server'
import { authMiddleware, legacyCall, orpc, rateLimitMiddleware } from '~/orpc'

export const add = orpc
  .use(authMiddleware)
  .use(rateLimitMiddleware(AddMcpServer))
  .input(AddMcpServer.payloadSchema)
  .effect(function* addHandler({ input }) {
    const handler = yield* McpServersRpcs.accessHandler('AddMcpServer')
    return yield* handler(input, legacyCall)
  })
