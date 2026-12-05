import { RpcGroup } from 'effect/rpc'

import { RequestLog } from '../middleware'
import { ContactSales } from './contact-sales'
import { ContactSupport } from './contact-support'

export const ContactRpcs = RpcGroup.make(
  ContactSupport,
  ContactSales
).middleware(RequestLog)
