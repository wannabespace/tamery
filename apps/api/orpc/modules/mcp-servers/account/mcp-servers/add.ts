import {
  McpServersRpcs,
  McpServersAddPayload,
} from '~/modules/mcp-servers/rpcs'
import { authMiddleware, legacyCall, orpc } from '~/orpc'

export const add = orpc
  .use(authMiddleware)
  .input(McpServersAddPayload)
  .effect(function* addHandler({ input }) {
    const handler = yield* McpServersRpcs.accessHandler('AddMcpServer')
    return yield* handler(input, legacyCall)
  })
