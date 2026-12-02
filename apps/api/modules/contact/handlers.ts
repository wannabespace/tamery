import { contact, contactSales } from './routers'
import { ContactRpcs } from './rpcs'

export const contactHandlers = ContactRpcs.toLayer({ contact, contactSales })
