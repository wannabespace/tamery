import { Layer, ManagedRuntime } from 'effect'

import { Acp } from './acp'
import { AgentActivity } from './agent-activity'
import { DeviceEncryption } from './device-encryption'
import { MachineHost } from './machine-host'
import { Mcp } from './mcp'
import { QueryProcess } from './query-process'

export const runtime = ManagedRuntime.make(
  Layer.mergeAll(
    Acp.layer.pipe(
      Layer.provideMerge(Mcp.layer),
      Layer.provideMerge(AgentActivity.layer)
    ),
    DeviceEncryption.layer,
    MachineHost.layer,
    QueryProcess.layer
  )
)
