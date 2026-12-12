import { CurrentSession } from '@tamery/api-contract/context'
import { McpServersRpcs } from '@tamery/api-contract/mcp-servers'
import {
  McpServerNotPublic,
  McpServersFull,
} from '@tamery/shared/errors/mcp-servers'
import { Effect } from 'effect'

import { Db } from '~/platform/db'

import { McpServers } from '../mcp-servers'

export const addMcpServerHandler = McpServersRpcs.toLayerHandler(
  'AddMcpServer',
  Effect.gen(function* makeAddMcpServer() {
    const mcpServers = yield* McpServers
    return (input) =>
      Effect.gen(function* add() {
        const { user } = yield* CurrentSession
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
      }).pipe(Db.orDie)
  })
)
