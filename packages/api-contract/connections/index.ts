import { RpcGroup } from 'effect/rpc'

import { RequestLog } from '../middleware'
import { ConnectionEvents } from './connection-events'
import { ConnectionResourceEvents } from './connection-resource-events'
import { CreateConnection } from './create-connection'
import { CreateConnectionResource } from './create-connection-resource'
import { MoveConnection } from './move-connection'
import { RemoveConnection } from './remove-connection'
import { RemoveConnectionResource } from './remove-connection-resource'
import { ResolveConnection } from './resolve-connection'
import { SyncConnectionResources } from './sync-connection-resources'
import { SyncConnections } from './sync-connections'
import { UpdateConnection } from './update-connection'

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
  SyncConnectionResources
).middleware(RequestLog)
