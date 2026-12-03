import { ContactRpcs, ContactSales } from '~/modules/contact/rpcs'
import { legacyCall, optionalAuthMiddleware, orpc } from '~/orpc'

export const contactSales = orpc
  .use(optionalAuthMiddleware)
  .input(ContactSales.payloadSchema)
  .effect(function* contactSalesHandler({ input }) {
    const handler = yield* ContactRpcs.accessHandler('ContactSales')
    return yield* handler(input, legacyCall)
  })
