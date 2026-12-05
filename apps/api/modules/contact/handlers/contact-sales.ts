import { ContactRpcs } from '@tamery/api-contract/contact'
import { RequestInfo } from '@tamery/api-contract/context'
import { Effect } from 'effect'

import { Contact } from '../contact'

export const contactSalesHandler = ContactRpcs.toLayerHandler(
  'ContactSales',
  Effect.gen(function* makeContactSales() {
    const contact = yield* Contact
    return ({ email, message }) =>
      Effect.gen(function* contactSales() {
        const info = yield* RequestInfo
        if (!(yield* contact.sendSales(email, message))) {
          info.log({ warning: 'Resend is not configured' })
        }
      })
  })
)
