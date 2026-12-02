import { RpcGroup } from 'effect/rpc'

import { AccountRpcs } from './modules/account/rpcs'
import { AiRpcs } from './modules/ai/rpcs'
import { BannerRpcs } from './modules/banner/rpcs'
import { BillingRpcs } from './modules/billing/rpcs'
import { ChatRpcs } from './modules/chat/rpcs'
import { ConnectionsRpcs } from './modules/connections/rpcs'
import { ContactRpcs } from './modules/contact/rpcs'
import { McpServersRpcs } from './modules/mcp-servers/rpcs'
import { QueriesRpcs } from './modules/queries/rpcs'
import { ReleaseAnnouncementRpcs } from './modules/release-announcement/rpcs'
import { SafeStorageRpcs } from './modules/safe-storage/rpcs'

export const ApiRpcs = RpcGroup.make()
  .merge(AccountRpcs)
  .merge(AiRpcs)
  .merge(BannerRpcs)
  .merge(BillingRpcs)
  .merge(ChatRpcs)
  .merge(ConnectionsRpcs)
  .merge(ContactRpcs)
  .merge(McpServersRpcs)
  .merge(QueriesRpcs)
  .merge(ReleaseAnnouncementRpcs)
  .merge(SafeStorageRpcs)
