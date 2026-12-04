import { Effect } from 'effect'

import { CurrentSession, RequestInfo } from '~/rpc/context'

import { Contact } from '../contact'
import { ContactRpcs } from '../rpcs'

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
