import { CurrentSession } from '@tamery/api-contract/context'
import { McpServersRpcs } from '@tamery/api-contract/mcp-servers'
import { Effect } from 'effect'

import { Db } from '~/platform/db'

import { McpServers } from '../mcp-servers'

export const removeMcpServerHandler = McpServersRpcs.toLayerHandler(
  'RemoveMcpServer',
  Effect.gen(function* makeRemoveMcpServer() {
    const mcpServers = yield* McpServers
    return ({ id }) =>
      Effect.andThen(CurrentSession, ({ user }) =>
        Effect.asVoid(mcpServers.remove(user.id, id))
      ).pipe(Db.orDie)
  })
)
