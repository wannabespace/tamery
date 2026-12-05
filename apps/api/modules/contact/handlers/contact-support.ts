import { ContactRpcs } from '@tamery/api-contract/contact'
import { CurrentSession, RequestInfo } from '@tamery/api-contract/context'
import { Effect } from 'effect'

import { Contact } from '../contact'

export const contactSupportHandler = ContactRpcs.toLayerHandler(
  'ContactSupport',
  Effect.gen(function* makeContactSupport() {
    const contact = yield* Contact
    return ({ message }) =>
      Effect.gen(function* contactSupport() {
        const { user } = yield* CurrentSession
        const info = yield* RequestInfo
        const emailData = yield* contact.send(user, message)
        info.log(
          emailData === null
            ? { warning: 'Resend is not configured' }
            : { emailData, emailSent: true }
        )
      })
  })
)
