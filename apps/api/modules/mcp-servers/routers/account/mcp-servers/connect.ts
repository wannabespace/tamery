import { Effect } from 'effect'

import { CurrentSession } from '~/rpc/context'
import { rateLimit } from '~/rpc/rate-limit'

import { McpServers } from '../../../mcp-servers'
import type { McpServersIdPayload } from '../../../rpcs'

export const connect = Effect.fn('account.mcpServers.connect')(
  function* connect(input: typeof McpServersIdPayload.Type) {
    const { user } = yield* CurrentSession
    yield* rateLimit({
      key: `mcp-servers-connect:${user.id}`,
      limit: 60,
      window: '1 hour',
    })
    const mcpServers = yield* McpServers
    return yield* mcpServers.connect(user.id, input.id)
  }
)
