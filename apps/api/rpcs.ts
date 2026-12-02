import { RpcGroup } from 'effect/rpc'

import { AccountRpcs } from './modules/account/rpcs'
import { BannerRpcs } from './modules/banner/rpcs'
import { BillingRpcs } from './modules/billing/rpcs'
import { ContactRpcs } from './modules/contact/rpcs'
import { ReleaseAnnouncementRpcs } from './modules/release-announcement/rpcs'

export const ApiRpcs = RpcGroup.make()
  .merge(AccountRpcs)
  .merge(BannerRpcs)
  .merge(BillingRpcs)
  .merge(ContactRpcs)
  .merge(ReleaseAnnouncementRpcs)
