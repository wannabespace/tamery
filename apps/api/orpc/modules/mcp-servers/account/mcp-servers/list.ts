import { McpServersRpcs } from '~/modules/mcp-servers/rpcs'
import { authMiddleware, legacyCall, orpc } from '~/orpc'

export const list = orpc.use(authMiddleware).effect(function* listHandler() {
  const handler = yield* McpServersRpcs.accessHandler('ListMcpServers')
  return yield* handler(undefined, legacyCall)
})
