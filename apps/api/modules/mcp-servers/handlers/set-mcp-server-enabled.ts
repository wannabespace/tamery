import { CurrentSession } from '@tamery/api-contract/context'
import { McpServersRpcs } from '@tamery/api-contract/mcp-servers'
import { Effect } from 'effect'

import { Db } from '~/platform/db'

import { McpServers } from '../mcp-servers'

export const setMcpServerEnabledHandler = McpServersRpcs.toLayerHandler(
  'SetMcpServerEnabled',
  Effect.gen(function* makeSetMcpServerEnabled() {
    const mcpServers = yield* McpServers
    return ({ enabled, id }) =>
      Effect.andThen(CurrentSession, ({ user }) =>
        Effect.asVoid(mcpServers.setEnabled(user.id, id, enabled))
      ).pipe(Db.orDie)
  })
)
