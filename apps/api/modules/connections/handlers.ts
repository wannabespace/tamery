import { schemaNotes as schemaNotesTable } from '@tamery/db/schema'
import { Effect } from 'effect'

import { CurrentSession } from '~/rpc/context'
import { createEvents, createUserScopedSync } from '~/rpc/sync'

import { Connections } from './connections'
import {
  connectionsPublisher,
  resourcesPublisher,
  schemaNotesPublisher,
} from './publishers'
import { ConnectionResources } from './resources'
import { ConnectionsRpcs } from './rpcs'
import { SchemaNote } from './rpcs/create-schema-note'
import { SchemaNotes } from './schema-notes'

export const connectionsHandlers = ConnectionsRpcs.toLayer(
  Effect.gen(function* makeConnectionsHandlers() {
    const connections = yield* Connections
    const resources = yield* ConnectionResources
    const schemaNotes = yield* SchemaNotes

    return ConnectionsRpcs.of({
      CreateConnection: (input) =>
        Effect.andThen(CurrentSession, ({ user }) =>
          connections.create(user.id, input)
        ),
      ConnectionEvents: createEvents(connectionsPublisher),
      MoveConnection: (input) =>
        Effect.andThen(CurrentSession, ({ user }) =>
          connections.move(user.id, input)
        ),
      RemoveConnection: ({ id }) =>
        Effect.andThen(CurrentSession, ({ user }) =>
          connections.remove(user.id, id)
        ),
      ResolveConnection: (input) =>
        Effect.andThen(CurrentSession, ({ user }) =>
          connections.resolve(user.id, input)
        ),
      SyncConnections: (input) =>
        Effect.andThen(CurrentSession, ({ user }) =>
          connections.sync(user.id, input)
        ),
      UpdateConnection: (input) =>
        Effect.andThen(CurrentSession, ({ user }) =>
          connections.update(user.id, input)
        ),
      CreateConnectionResource: (input) =>
        Effect.andThen(CurrentSession, ({ user }) =>
          resources.create(user.id, input)
        ),
      ConnectionResourceEvents: createEvents(resourcesPublisher),
      RemoveConnectionResource: ({ id }) =>
        Effect.andThen(CurrentSession, ({ user }) =>
          resources.remove(user.id, id)
        ),
      SyncConnectionResources: (input) =>
        Effect.andThen(CurrentSession, ({ user }) =>
          resources.sync(user.id, input)
        ),
      CreateSchemaNote: (input) =>
        Effect.andThen(CurrentSession, ({ user }) =>
          schemaNotes.create(user.id, input)
        ),
      SchemaNoteEvents: createEvents(schemaNotesPublisher),
      RemoveSchemaNote: ({ id }) =>
        Effect.andThen(CurrentSession, ({ user }) =>
          schemaNotes.remove(user.id, id)
        ),
      SyncSchemaNotes: createUserScopedSync(schemaNotesTable, SchemaNote),
      UpdateSchemaNote: (input) =>
        Effect.andThen(CurrentSession, ({ user }) =>
          schemaNotes.update(user.id, input)
        ),
    })
  })
)
