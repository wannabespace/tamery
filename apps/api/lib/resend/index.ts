import { NodeRedis } from '@effect/platform-node'
import { CONTACT_EMAIL } from '@tamery/shared/constants'
import { sanitizeLogData } from '@tamery/shared/telemetry/sanitize-log'
import { Cause, Context, Effect, Layer, Redacted } from 'effect'
import { RateLimiter } from 'effect/persistence'
import type { ComponentProps } from 'react'
import type { CreateEmailOptions } from 'resend'

import { ApiConfig } from '~/platform/config'
import { Resend } from '~/platform/resend'

import { withMainUrl } from './components/base'
import * as templatesNamespace from './templates'

const templates = { ...templatesNamespace }

const NO_REPLY_EMAIL = 'no-reply@tamery.app'

// WARN(security): Anyone can make a request fail, and alerts share the Resend quota sign-in codes need.
const ALERTS_PER_MINUTE = 10

const DUPLICATE_WINDOW_SECONDS = 10 * 60

const make = Effect.gen(function* makeEmails() {
  const { client: redis } = yield* NodeRedis.NodeRedis
  const limiter = yield* RateLimiter.RateLimiter
  const resend = yield* Resend
  const config = yield* ApiConfig
  const keyedHash = Redacted.value(config.BETTER_AUTH_SECRET)

  const send = <
    T extends keyof typeof templates,
    P extends ComponentProps<(typeof templates)[T]>,
  >({
    to,
    subject,
    template,
    props,
  }: {
    to: string
    subject: string
    template: T
  } & (keyof P extends never ? { props?: never } : { props: P })) =>
    Effect.gen(function* sendEmail() {
      if (!resend) {
        // WARN(security): Logs the sign-in code on purpose: dev signs in from this log, and production requires RESEND_API_KEY.
        yield* Effect.logError('Resend email service is not configured.', {
          props,
          subject,
          template,
          to,
        })
        return false
      }

      if (
        template === 'Alert' &&
        !(yield* limiter
          .consume({
            key: 'resend:alerts',
            limit: ALERTS_PER_MINUTE,
            window: '1 minute',
          })
          .pipe(
            Effect.as(true),
            Effect.catchReason('RateLimiterError', 'RateLimitExceeded', () =>
              Effect.succeed(false)
            )
          ))
      ) {
        return false
      }

      const Template = templates[template] as (props?: P) => React.ReactElement
      const options: CreateEmailOptions = {
        from: `Tamery <${NO_REPLY_EMAIL}>`,
        react: Template(props),
        replyTo: CONTACT_EMAIL,
        subject,
        to,
      }
      // WARN(security): Keyed: the message holds a six-digit sign-in code, which a plain hash gives up to brute force.
      const key = `resend:${new Bun.CryptoHasher('sha256', keyedHash).update(JSON.stringify(options)).digest('hex')}`
      const claimed = yield* Effect.promise(() =>
        redis.set(key, '1', {
          condition: 'NX',
          expiration: { type: 'EX', value: DUPLICATE_WINDOW_SECONDS },
        })
      )

      if (claimed) {
        yield* Effect.promise(() =>
          resend.emails.send({
            ...options,
            react: withMainUrl(config.MAIN_URL, options.react),
          })
        ).pipe(
          Effect.andThen(({ error }) =>
            error ? Effect.fail(error) : Effect.void
          ),
          Effect.onError(() => Effect.promise(() => redis.del(key)))
        )
      }

      return true
    }).pipe(
      // WARN(contract): Never fails: auth database hooks send mid-operation, so a failure would leave e.g. 2FA half-disabled.
      Effect.catchCause((cause) =>
        Effect.logError(
          'Resend email service error',
          sanitizeLogData(Cause.squash(cause))
        ).pipe(Effect.as(false))
      )
    )

  return {
    alert: (alert: { service: string; subject: string; text: string }) =>
      config.ALERTS_EMAIL
        ? send({
            props: { service: alert.service, text: alert.text },
            subject: `Alert from ${alert.service}: ${alert.subject}`,
            template: 'Alert',
            to: config.ALERTS_EMAIL,
          })
        : Effect.succeed(false),
    send,
  }
})

export class Emails extends Context.Service<
  Emails,
  Effect.Success<typeof make>
>()('platform/Emails') {
  static readonly layer = Layer.effect(this, make)
}
