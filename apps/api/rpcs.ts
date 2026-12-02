import { RpcGroup } from 'effect/rpc'

import { AiRpcs } from './modules/ai/rpcs'
import { ContactRpcs } from './modules/contact/rpcs'
import { McpServersRpcs } from './modules/mcp-servers/rpcs'
import { SafeStorageRpcs } from './modules/safe-storage/rpcs'

export const ApiRpcs = RpcGroup.make()
  .merge(AiRpcs)
  .merge(ContactRpcs)
  .merge(McpServersRpcs)
  .merge(SafeStorageRpcs)
