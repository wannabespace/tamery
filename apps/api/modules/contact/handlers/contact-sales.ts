import { Effect } from 'effect'

import { RequestInfo } from '~/rpc/context'

import { Contact } from '../contact'
import { ContactRpcs } from '../rpcs'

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
