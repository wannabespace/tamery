import process from 'node:process'

import { Context, Effect, Layer } from 'effect'
import { PostHog } from 'posthog-node'

import { env } from './env'
import { Vault } from './vault'

const SHUTDOWN_TIMEOUT_MS = 2000

const DO_NOT_TRACK = /^(?:1|true)$/iu.test(process.env.DO_NOT_TRACK ?? '')

const make = Effect.gen(function* makeAnalytics() {
  const vault = yield* Vault
  let client: PostHog | null = null
  return {
    /** WARN(security): Enums and counts only, never names, SQL, values or error messages (privacy policy). */
    capture: (
      event: string,
      properties: Record<string, boolean | number | string | null>
    ) =>
      Effect.gen(function* capture() {
        const posthog =
          env.POSTHOG_TOKEN && !DO_NOT_TRACK
            ? (client ??= new PostHog(env.POSTHOG_TOKEN, {
                flushAt: 1,
                host: 'https://eu.i.posthog.com',
              }))
            : null
        const account = posthog && (yield* vault.account)
        if (account) {
          posthog.capture({
            distinctId: account.id,
            event,
            properties: {
              app: 'cli',
              app_version: env.VERSION,
              os: process.platform,
              ...properties,
            },
          })
        }
      }).pipe(Effect.ignoreCause),
    shutdown: Effect.tryPromise(async () => {
      await client?.shutdown(SHUTDOWN_TIMEOUT_MS)
    }).pipe(Effect.ignore),
  }
})

export class Analytics extends Context.Service<
  Analytics,
  Effect.Success<typeof make>
>()('cli/Analytics') {
  static readonly layer = Layer.effect(this, make)
}
