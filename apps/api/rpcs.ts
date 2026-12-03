import { RpcGroup } from 'effect/rpc'

import { AccountRpcs } from './modules/account/rpcs'
import { BillingRpcs } from './modules/billing/rpcs'
import { ContactRpcs } from './modules/contact/rpcs'
import { ReleaseAnnouncementRpcs } from './modules/release-announcement/rpcs'
import { SafeStorageRpcs } from './modules/safe-storage/rpcs'

export const ApiRpcs = RpcGroup.make()
  .merge(AccountRpcs)
  .merge(BillingRpcs)
  .merge(ContactRpcs)
  .merge(ReleaseAnnouncementRpcs)
  .merge(SafeStorageRpcs)
