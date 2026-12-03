import { Effect } from 'effect'

import { CurrentSession, RequestInfo } from '~/rpc/context'
import { rateLimit } from '~/rpc/rate-limit'

import { Contact } from './contact'
import { ContactRpcs } from './rpcs'

export const contactHandlers = ContactRpcs.toLayer(
  Effect.gen(function* makeContactHandlers() {
    const contact = yield* Contact

    return ContactRpcs.of({
      ContactSupport: ({ message }) =>
        Effect.gen(function* contactSupport() {
          const { user } = yield* CurrentSession
          const info = yield* RequestInfo
          yield* rateLimit({
            key: `contact:${user.id}`,
            limit: 5,
            window: '1 hour',
          })
          const emailData = yield* contact.send(user, message)
          info.log(
            emailData === null
              ? { warning: 'Resend is not configured' }
              : { emailData, emailSent: true }
          )
        }),
      ContactSales: ({ email, message }) =>
        Effect.gen(function* contactSales() {
          const info = yield* RequestInfo
          yield* rateLimit({
            key: `contact-sales:${info.clientIp ?? 'unknown'}`,
            limit: 5,
            window: '1 hour',
          })
          if (!(yield* contact.sendSales(email, message))) {
            info.log({ warning: 'Resend is not configured' })
          }
        }),
    })
  })
)
