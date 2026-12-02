import { RpcGroup } from 'effect/rpc'

import { ContactRpcs } from './modules/contact/rpcs'

export const ApiRpcs = RpcGroup.make().merge(ContactRpcs)
