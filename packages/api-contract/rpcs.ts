import { RpcGroup } from 'effect/rpc'

import { AccountRpcs } from './account'
import { AiRpcs } from './ai'
import { BannerRpcs } from './banner'
import { BillingRpcs } from './billing'
import { ChatRpcs } from './chat'
import { ConnectionsRpcs } from './connections'
import { ContactRpcs } from './contact'
import { MachinesRpcs } from './machines'
import { McpServersRpcs } from './mcp-servers'
import { QueriesRpcs } from './queries'
import { ReleaseAnnouncementRpcs } from './release-announcement'
import { SafeStorageRpcs } from './safe-storage'
import { SharesRpcs } from './shares'
import { WorkspacesRpcs } from './workspaces'

export const ApiRpcs = RpcGroup.make()
  .merge(AccountRpcs)
  .merge(AiRpcs)
  .merge(BannerRpcs)
  .merge(BillingRpcs)
  .merge(ChatRpcs)
  .merge(ConnectionsRpcs)
  .merge(ContactRpcs)
  .merge(MachinesRpcs)
  .merge(McpServersRpcs)
  .merge(QueriesRpcs)
  .merge(ReleaseAnnouncementRpcs)
  .merge(SafeStorageRpcs)
  .merge(SharesRpcs)
  .merge(WorkspacesRpcs)
