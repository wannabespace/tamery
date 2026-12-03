import { ContactRpcs } from '~/modules/contact/rpcs'
import { ContactSales } from '~/modules/contact/rpcs/contact-sales'
import {
  legacyCall,
  optionalAuthMiddleware,
  orpc,
  rateLimitMiddleware,
} from '~/orpc'

export const contactSales = orpc
  .use(optionalAuthMiddleware)
  .use(rateLimitMiddleware(ContactSales))
  .input(ContactSales.payloadSchema)
  .effect(function* contactSalesHandler({ input }) {
    const handler = yield* ContactRpcs.accessHandler('ContactSales')
    return yield* handler(input, legacyCall)
  })
