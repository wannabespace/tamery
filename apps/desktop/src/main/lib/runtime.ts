import { Layer, ManagedRuntime } from 'effect'

import { DeviceEncryption } from './device-encryption'
import { MachineHost } from './machine-host'
import { Mcp } from './mcp'
import { QueryProcess } from './query-process'

export const runtime = ManagedRuntime.make(
  Layer.mergeAll(
    DeviceEncryption.layer,
    MachineHost.layer,
    Mcp.layer,
    QueryProcess.layer
  )
)
