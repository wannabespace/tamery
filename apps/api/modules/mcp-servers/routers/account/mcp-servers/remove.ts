import { Effect } from 'effect'

import { CurrentSession } from '~/rpc/context'

import { McpServers } from '../../../mcp-servers'
import type { McpServersIdPayload } from '../../../rpcs'

export const remove = Effect.fn('account.mcpServers.remove')(function* remove(
  input: typeof McpServersIdPayload.Type
) {
  const { user } = yield* CurrentSession
  const mcpServers = yield* McpServers
  yield* mcpServers.remove(user.id, input.id)
})
