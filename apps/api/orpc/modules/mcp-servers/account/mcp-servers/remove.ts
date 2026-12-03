import { McpServersRpcs, McpServersIdPayload } from '~/modules/mcp-servers/rpcs'
import { authMiddleware, legacyCall, orpc } from '~/orpc'

export const remove = orpc
  .use(authMiddleware)
  .input(McpServersIdPayload)
  .effect(function* removeHandler({ input }) {
    const handler = yield* McpServersRpcs.accessHandler('RemoveMcpServer')
    return yield* handler(input, legacyCall)
  })
