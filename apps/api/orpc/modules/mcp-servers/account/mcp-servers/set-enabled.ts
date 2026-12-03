import {
  McpServersRpcs,
  McpServersSetEnabledPayload,
} from '~/modules/mcp-servers/rpcs'
import { authMiddleware, legacyCall, orpc } from '~/orpc'

export const setEnabled = orpc
  .use(authMiddleware)
  .input(McpServersSetEnabledPayload)
  .effect(function* setEnabledHandler({ input }) {
    const handler = yield* McpServersRpcs.accessHandler('SetMcpServerEnabled')
    return yield* handler(input, legacyCall)
  })
