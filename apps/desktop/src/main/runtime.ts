import { Layer, ManagedRuntime } from 'effect'

import { Acp } from './agents/acp'
import { AgentActivity } from './agents/agent-activity'
import { Commands } from './folders/commands'
import { DeviceEncryption } from './keys/device-encryption'
import { Mcp } from './mcp/mcp'
import { MachineHost } from './processes/machine-host'
import { QueryProcess } from './processes/query-process'

export const runtime = ManagedRuntime.make(
  Layer.mergeAll(
    Acp.layer.pipe(
      Layer.provideMerge(Mcp.layer),
      Layer.provideMerge(AgentActivity.layer)
    ),
    Commands.layer,
    DeviceEncryption.layer,
    MachineHost.layer,
    QueryProcess.layer
  )
)
