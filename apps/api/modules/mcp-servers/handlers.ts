import {
  McpServerNotPublic,
  McpServersFull,
} from '@tamery/shared/errors/mcp-servers'
import { Effect } from 'effect'

import { CurrentSession } from '~/rpc/context'
import { rateLimit } from '~/rpc/rate-limit'

import { McpServers } from './mcp-servers'
import { McpServersRpcs } from './rpcs'

export const mcpServersHandlers = McpServersRpcs.toLayer(
  Effect.gen(function* makeMcpServersHandlers() {
    const mcpServers = yield* McpServers

    return McpServersRpcs.of({
      AddMcpServer: (input) =>
        Effect.gen(function* add() {
          const { user } = yield* CurrentSession
          yield* rateLimit({
            key: `mcp-servers-add:${user.id}`,
            limit: 30,
            window: '1 hour',
          })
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
        }),
      ConnectMcpServer: ({ id }) =>
        Effect.gen(function* connect() {
          const { user } = yield* CurrentSession
          yield* rateLimit({
            key: `mcp-servers-connect:${user.id}`,
            limit: 60,
            window: '1 hour',
          })
          return yield* mcpServers.connect(user.id, id)
        }),
      ListMcpServers: () =>
        Effect.andThen(CurrentSession, ({ user }) => mcpServers.list(user.id)),
      RemoveMcpServer: ({ id }) =>
        Effect.andThen(CurrentSession, ({ user }) =>
          Effect.asVoid(mcpServers.remove(user.id, id))
        ),
      SetMcpServerEnabled: ({ enabled, id }) =>
        Effect.andThen(CurrentSession, ({ user }) =>
          Effect.asVoid(mcpServers.setEnabled(user.id, id, enabled))
        ),
    })
  })
)
