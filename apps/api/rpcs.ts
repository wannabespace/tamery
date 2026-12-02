import { RpcGroup } from 'effect/rpc'

import { ContactRpcs } from './modules/contact/rpcs'
import { MachinesRpcs } from './modules/machines/rpcs'
import { SharesRpcs } from './modules/shares/rpcs'
import { WorkspacesRpcs } from './modules/workspaces/rpcs'

export const ApiRpcs = RpcGroup.make()
  .merge(ContactRpcs)
  .merge(MachinesRpcs)
  .merge(SharesRpcs)
  .merge(WorkspacesRpcs)
