import { McpServersRpcs } from '~/modules/mcp-servers/rpcs'
import { SetMcpServerEnabled } from '~/modules/mcp-servers/rpcs/set-mcp-server-enabled'
import { authMiddleware, legacyCall, orpc } from '~/orpc'

export const setEnabled = orpc
  .use(authMiddleware)
  .input(SetMcpServerEnabled.payloadSchema)
  .effect(function* setEnabledHandler({ input }) {
    const handler = yield* McpServersRpcs.accessHandler('SetMcpServerEnabled')
    return yield* handler(input, legacyCall)
  })
