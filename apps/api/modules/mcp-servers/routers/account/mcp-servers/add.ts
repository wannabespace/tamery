import {
  McpServerNotPublic,
  McpServersFull,
} from '@tamery/shared/errors/mcp-servers'
import { Effect } from 'effect'

import { CurrentSession } from '~/rpc/context'
import { rateLimit } from '~/rpc/rate-limit'

import { McpServers } from '../../../mcp-servers'
import type { McpServersAddPayload } from '../../../rpcs'

export const add = Effect.fn('account.mcpServers.add')(function* add(
  input: typeof McpServersAddPayload.Type
) {
  const { user } = yield* CurrentSession
  yield* rateLimit({
    key: `mcp-servers-add:${user.id}`,
    limit: 30,
    window: '1 hour',
  })
  const mcpServers = yield* McpServers
  const added = yield* mcpServers.add(user.id, {
    headers: [...input.headers],
    name: input.name,
    url: input.url,
  })
  if (added.kind === 'private') {
    return yield* new McpServerNotPublic()
  }
  if (added.kind === 'full') {
    return yield* new McpServersFull()
  }
  return added
})
