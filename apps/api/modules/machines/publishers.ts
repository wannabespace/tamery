import { Schema } from 'effect'

import { Publisher } from '~/platform/publisher'
import { SyncChange } from '~/rpc/schemas'

import { ConnectionMachine } from './rpcs/create-connection-machine'
import { Machine } from './rpcs/machine-events'

export const signInEvents = Publisher.channel(
  'publisher:code-challenge',
  Schema.Struct({ ready: Schema.Boolean })
)

export const machineEvents = Publisher.channel(
  'publisher:machines',
  SyncChange(Machine)
)

export const connectionMachineEvents = Publisher.channel(
  'publisher:connection-machines',
  SyncChange(ConnectionMachine)
)

export const changeType = (row: { createdAt: Date; updatedAt: Date }) =>
  row.createdAt.getTime() === row.updatedAt.getTime()
    ? ('insert' as const)
    : ('update' as const)
