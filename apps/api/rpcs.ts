import { RpcGroup } from 'effect/rpc'

import { ChatRpcs } from './modules/chat/rpcs'
import { ContactRpcs } from './modules/contact/rpcs'

export const ApiRpcs = RpcGroup.make().merge(ChatRpcs).merge(ContactRpcs)
