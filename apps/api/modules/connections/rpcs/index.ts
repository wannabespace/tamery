import { RpcGroup } from 'effect/rpc'

import { RequestLog } from '../../../rpc/middleware'
import { ConnectionEvents } from './connection-events'
import { ConnectionResourceEvents } from './connection-resource-events'
import { CreateConnection } from './create-connection'
import { CreateConnectionResource } from './create-connection-resource'
import { CreateSchemaNote } from './create-schema-note'
import { MoveConnection } from './move-connection'
import { RemoveConnection } from './remove-connection'
import { RemoveConnectionResource } from './remove-connection-resource'
import { RemoveSchemaNote } from './remove-schema-note'
import { ResolveConnection } from './resolve-connection'
import { SchemaNoteEvents } from './schema-note-events'
import { SyncConnectionResources } from './sync-connection-resources'
import { SyncConnections } from './sync-connections'
import { SyncSchemaNotes } from './sync-schema-notes'
import { UpdateConnection } from './update-connection'
import { UpdateSchemaNote } from './update-schema-note'

export const ConnectionsRpcs = RpcGroup.make(
  CreateConnection,
  ConnectionEvents,
  MoveConnection,
  RemoveConnection,
  ResolveConnection,
  SyncConnections,
  UpdateConnection,
  CreateConnectionResource,
  ConnectionResourceEvents,
  RemoveConnectionResource,
  SyncConnectionResources,
  CreateSchemaNote,
  SchemaNoteEvents,
  RemoveSchemaNote,
  SyncSchemaNotes,
  UpdateSchemaNote
).middleware(RequestLog)
