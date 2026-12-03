import { McpServersRpcs, RemoveMcpServer } from '~/modules/mcp-servers/rpcs'
import { authMiddleware, legacyCall, orpc } from '~/orpc'

export const remove = orpc
  .use(authMiddleware)
  .input(RemoveMcpServer.payloadSchema)
  .effect(function* removeHandler({ input }) {
    const handler = yield* McpServersRpcs.accessHandler('RemoveMcpServer')
    return yield* handler(input, legacyCall)
  })
