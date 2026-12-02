import { Effect } from 'effect'

import { CurrentSession, RequestInfo } from '~/rpc/context'
import { rateLimit } from '~/rpc/rate-limit'

import { Contact } from '../contact'
import type { ContactPayload } from '../rpcs'

export const contact = Effect.fn('contact')(function* contact(
  input: typeof ContactPayload.Type
) {
  const { user } = yield* CurrentSession
  yield* rateLimit({ key: `contact:${user.id}`, limit: 5, window: '1 hour' })
  const service = yield* Contact
  const emailData = yield* service.send(user, input.message)
  const info = yield* RequestInfo

  if (emailData === null) {
    info.log({ warning: 'Resend is not configured' })
    return
  }

  info.log({ emailData, emailSent: true })
})
