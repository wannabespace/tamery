import { Layer } from 'effect'

import { contactSalesHandler } from './contact-sales'
import { contactSupportHandler } from './contact-support'

export const contactHandlers = Layer.mergeAll(
  contactSalesHandler,
  contactSupportHandler
)
