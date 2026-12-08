import { sanitizeLogData } from '@tamery/shared/telemetry/sanitize-log'
import { Context, Effect, Layer } from 'effect'
import { PostHog as PostHogClient } from 'posthog-node'

import { ApiConfig } from './config'

export class PostHog extends Context.Service<PostHog, PostHogClient | null>()(
  'platform/PostHog'
) {
  static readonly layer = Layer.effect(
    this,
    Effect.gen(function* makePostHog() {
      const { POSTHOG_TOKEN } = yield* ApiConfig
      if (!POSTHOG_TOKEN) {
        return null
      }
      return yield* Effect.acquireRelease(
        Effect.sync(
          () =>
            new PostHogClient(POSTHOG_TOKEN, {
              beforeSend: (event) =>
                event.event === '$exception'
                  ? {
                      ...event,
                      properties: {
                        ...event.properties,
                        $exception_list: sanitizeLogData(
                          event.properties?.$exception_list
                        ),
                      },
                    }
                  : event,
              // WARN(engine): A crash skips the SIGTERM flush, so a batched event dies with the instance.
              flushAt: 1,
              host: 'https://eu.i.posthog.com',
            })
        ),
        (client) => Effect.promise(() => client.shutdown())
      )
    })
  )
}
