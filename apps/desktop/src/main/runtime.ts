import { Layer, ManagedRuntime } from 'effect'

import { Acp } from './agents/acp'
import { AgentActivity } from './agents/agent-activity'
import { AgentHost } from './agents/agent-host'
import { Commands } from './folders/commands'
import { DeviceEncryption } from './keys/device-encryption'
import { Mcp } from './mcp/mcp'
import { MachineHost } from './processes/machine-host'
import { QueryProcess } from './processes/query-process'

export const runtime = ManagedRuntime.make(
  Layer.mergeAll(
    MachineHost.layer.pipe(
      Layer.provideMerge(AgentHost.layer),
      Layer.provideMerge(Acp.layer),
      Layer.provideMerge(Mcp.layer),
      Layer.provideMerge(AgentActivity.layer)
    ),
    Commands.layer,
    DeviceEncryption.layer,
    QueryProcess.layer
  )
)
