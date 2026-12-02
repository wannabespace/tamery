import { Effect } from 'effect'

import { CurrentSession } from '~/rpc/context'

import { McpServers } from '../../../mcp-servers'

export const list = Effect.fn('account.mcpServers.list')(function* list() {
  const { user } = yield* CurrentSession
  const mcpServers = yield* McpServers
  return yield* mcpServers.list(user.id)
})
