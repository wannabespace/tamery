import { RpcGroup } from 'effect/rpc'

import { AccountRpcs } from './modules/account/rpcs'
import { AiRpcs } from './modules/ai/rpcs'
import { BannerRpcs } from './modules/banner/rpcs'
import { BillingRpcs } from './modules/billing/rpcs'
import { ConnectionsRpcs } from './modules/connections/rpcs'
import { ContactRpcs } from './modules/contact/rpcs'
import { McpServersRpcs } from './modules/mcp-servers/rpcs'
import { ReleaseAnnouncementRpcs } from './modules/release-announcement/rpcs'
import { SafeStorageRpcs } from './modules/safe-storage/rpcs'
import { WorkspacesRpcs } from './modules/workspaces/rpcs'

export const ApiRpcs = RpcGroup.make()
  .merge(AccountRpcs)
  .merge(AiRpcs)
  .merge(BannerRpcs)
  .merge(BillingRpcs)
  .merge(ConnectionsRpcs)
  .merge(ContactRpcs)
  .merge(McpServersRpcs)
  .merge(ReleaseAnnouncementRpcs)
  .merge(SafeStorageRpcs)
  .merge(WorkspacesRpcs)
