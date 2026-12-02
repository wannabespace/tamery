import { RpcGroup } from 'effect/rpc'

import { ConnectionsRpcs } from './modules/connections/rpcs'
import { ContactRpcs } from './modules/contact/rpcs'
import { QueriesRpcs } from './modules/queries/rpcs'

export const ApiRpcs = RpcGroup.make()
  .merge(ConnectionsRpcs)
  .merge(ContactRpcs)
  .merge(QueriesRpcs)
