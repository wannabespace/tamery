import { McpServersRpcs } from '~/modules/mcp-servers/rpcs'
import { RemoveMcpServer } from '~/modules/mcp-servers/rpcs/remove-mcp-server'
import { authMiddleware, legacyCall, orpc } from '~/orpc'

export const remove = orpc
  .use(authMiddleware)
  .input(RemoveMcpServer.payloadSchema)
  .effect(function* removeHandler({ input }) {
    const handler = yield* McpServersRpcs.accessHandler('RemoveMcpServer')
    return yield* handler(input, legacyCall)
  })
