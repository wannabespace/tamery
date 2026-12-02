import { RpcGroup } from 'effect/rpc'

import { AiRpcs } from './modules/ai/rpcs'
import { ConnectionsRpcs } from './modules/connections/rpcs'
import { ContactRpcs } from './modules/contact/rpcs'
import { McpServersRpcs } from './modules/mcp-servers/rpcs'
import { QueriesRpcs } from './modules/queries/rpcs'
import { SafeStorageRpcs } from './modules/safe-storage/rpcs'

export const ApiRpcs = RpcGroup.make()
  .merge(AiRpcs)
  .merge(ConnectionsRpcs)
  .merge(ContactRpcs)
  .merge(McpServersRpcs)
  .merge(QueriesRpcs)
  .merge(SafeStorageRpcs)
