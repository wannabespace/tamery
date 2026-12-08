import { CONTACT_EMAIL } from '@tamery/shared/constants'
import { Context, Effect, Layer } from 'effect'

import { ApiConfig } from '~/platform/config'
import { withMainUrl } from '~/platform/emails/components/base'
import { ContactReceived } from '~/platform/emails/templates'
import { Resend } from '~/platform/resend'

const FROM = `Tamery <${CONTACT_EMAIL}>`

const toHtml = (text: string) => Bun.escapeHTML(text).replaceAll('\n', '<br>')

const make = Effect.gen(function* makeContact() {
  const client = yield* Resend
  const { MAIN_URL } = yield* ApiConfig

  return {
    send: Effect.fn(function* send(
      user: { email: string; name: string },
      message: string
    ) {
      if (!client) {
        return null
      }

      const { data, error } = yield* Effect.promise(() =>
        client.batch.send([
          {
            from: FROM,
            html: `<p>From: ${Bun.escapeHTML(user.email)}</p><p>Message:<br>${toHtml(message)}</p>`,
            subject: `Contact request from ${user.email}`,
            to: CONTACT_EMAIL,
          },
          {
            from: FROM,
            react: withMainUrl(
              MAIN_URL,
              ContactReceived({ name: user.name || user.email })
            ),
            subject: "We've received your message",
            to: user.email,
          },
        ])
      )

      if (error) {
        return yield* Effect.die(error)
      }

      return data.data
    }),
    // WARN(security): Unauthenticated: only ever mail CONTACT_EMAIL, never the submitted address, or it becomes a relay.
    sendSales: Effect.fn(function* sendSales(email: string, message: string) {
      if (!client) {
        return false
      }

      const { error } = yield* Effect.promise(() =>
        client.emails.send({
          from: FROM,
          html: `<p>From: ${Bun.escapeHTML(email)}</p><p>${toHtml(message)}</p>`,
          replyTo: email,
          subject: `Enterprise request from ${email}`,
          to: CONTACT_EMAIL,
        })
      )

      if (error) {
        return yield* Effect.die(error)
      }

      return true
    }),
  }
})

export class Contact extends Context.Service<
  Contact,
  Effect.Success<typeof make>
>()('contact/Contact') {
  static readonly layer = Layer.effect(this, make)
}
