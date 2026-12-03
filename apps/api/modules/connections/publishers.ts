import { connections } from '@tamery/db/schema'
import { omit } from '@tamery/shared/utils'
import { getColumns } from 'drizzle-orm'
import { Effect } from 'effect'

import { Publisher } from '~/platform/publisher'
import { SyncChange } from '~/rpc/schemas'

import { Connection } from './rpcs/create-connection'
import { ConnectionResource } from './rpcs/create-connection-resource'
import { SchemaNote } from './rpcs/create-schema-note'

/** WARN(security): A device persists synced rows as-is, so the string reaches it only through `resolve`. */
export const syncedColumns = omit(getColumns(connections), ['connectionString'])

export const publishToUsers = <A>(
  channel: { readonly publish: (key: string, value: A) => Effect.Effect<void> },
  userIds: readonly string[],
  changes: readonly A[]
) =>
  Effect.forEach(
    userIds,
    (userId) =>
      Effect.forEach(changes, (change) => channel.publish(userId, change), {
        discard: true,
      }),
    { discard: true }
  )

export const connectionsPublisher = Publisher.channel(
  'publisher:connections',
  SyncChange(Connection)
)

export const resourcesPublisher = Publisher.channel(
  'publisher:connections-resources',
  SyncChange(ConnectionResource)
)

export const schemaNotesPublisher = Publisher.channel(
  'publisher:schema-notes',
  SyncChange(SchemaNote)
)
