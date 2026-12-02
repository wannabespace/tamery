import { Effect } from 'effect'

import { CurrentSession } from '~/rpc/context'

import { McpServers } from '../../../mcp-servers'
import type { McpServersSetEnabledPayload } from '../../../rpcs'

export const setEnabled = Effect.fn('account.mcpServers.setEnabled')(
  function* setEnabled(input: typeof McpServersSetEnabledPayload.Type) {
    const { user } = yield* CurrentSession
    const mcpServers = yield* McpServers
    yield* mcpServers.setEnabled(user.id, input.id, input.enabled)
  }
)
