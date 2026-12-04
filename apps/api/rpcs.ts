import { RpcGroup } from 'effect/rpc'

import { AccountRpcs } from './modules/account/rpcs'
import { AiRpcs } from './modules/ai/rpcs'
import { BannerRpcs } from './modules/banner/rpcs'
import { BillingRpcs } from './modules/billing/rpcs'
import { ContactRpcs } from './modules/contact/rpcs'
import { McpServersRpcs } from './modules/mcp-servers/rpcs'
import { ReleaseAnnouncementRpcs } from './modules/release-announcement/rpcs'
import { SafeStorageRpcs } from './modules/safe-storage/rpcs'

export const ApiRpcs = RpcGroup.make()
  .merge(AccountRpcs)
  .merge(AiRpcs)
  .merge(BannerRpcs)
  .merge(BillingRpcs)
  .merge(ContactRpcs)
  .merge(McpServersRpcs)
  .merge(ReleaseAnnouncementRpcs)
  .merge(SafeStorageRpcs)
