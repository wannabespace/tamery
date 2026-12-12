import { NodeRedis } from '@effect/platform-node'
import { ChatStream } from '@tamery/ai/server/features'
import { setupPortlessEnvs } from '@tamery/shared/net/portless-env-node'
import { jsonLogger } from '@tamery/shared/telemetry/sanitize-log'
import {
  Config,
  ConfigProvider,
  Effect,
  Layer,
  Logger,
  ManagedRuntime,
  Redacted,
} from 'effect'
import { FetchHttpClient } from 'effect/http'
import { RateLimiter } from 'effect/persistence'

import { SessionActivity } from '~/auth/session-activity'
import { accountLayer } from '~/modules/account'
import { bannerLayer } from '~/modules/banner'
import { billingLayer } from '~/modules/billing'
import { chatLayer } from '~/modules/chat'
import { connectionsLayer } from '~/modules/connections'
import { contactLayer } from '~/modules/contact'
import { machinesLayer } from '~/modules/machines'
import { mcpServersLayer } from '~/modules/mcp-servers'
import { queriesLayer } from '~/modules/queries'
import { releaseAnnouncementLayer } from '~/modules/release-announcement'
import { safeStorageLayer } from '~/modules/safe-storage'
import { sharesLayer } from '~/modules/shares'
import { workspacesLayer } from '~/modules/workspaces'
import { BackgroundWork } from '~/platform/background'
import { ApiConfig } from '~/platform/config'
import { Db } from '~/platform/db'
import { Emails } from '~/platform/emails'
import { GitHub } from '~/platform/github'
import { PostHog } from '~/platform/posthog'
import { Publisher } from '~/platform/publisher'
import { Resend } from '~/platform/resend'
import { Stripe } from '~/platform/stripe'
import { tracingLayer } from '~/platform/tracing'

// WARN(race): `fromEnv` reads the environment once, so portless fills dev URLs in before the provider exists.
const envProvider = ConfigProvider.layer(
  Effect.gen(function* makeEnvProvider() {
    if (
      (yield* Config.String('NODE_ENV').pipe(Config.withDefault(''))) ===
      'development'
    ) {
      setupPortlessEnvs({
        API_URL: 'api.local.tamery',
        MAIN_URL: 'main.local.tamery',
        WEB_URL: 'app.local.tamery',
      })
    }
    return ConfigProvider.fromEnv()
  })
)

const redisLayer = Layer.unwrap(
  ApiConfig.pipe(
    Effect.map(({ REDIS_CA, REDIS_URL }) =>
      NodeRedis.layer({
        socket: REDIS_CA ? { ca: REDIS_CA, tls: true } : undefined,
        url: Redacted.value(REDIS_URL),
      })
    )
  )
)

const loggerLayer = Layer.unwrap(
  ApiConfig.pipe(
    Effect.map(({ NODE_ENV }) =>
      Logger.layer([jsonLogger(NODE_ENV !== 'production')])
    )
  )
)

export const runtime = ManagedRuntime.make(
  Layer.mergeAll(
    accountLayer,
    bannerLayer,
    chatLayer,
    contactLayer,
    machinesLayer,
    queriesLayer,
    releaseAnnouncementLayer,
    sharesLayer
  ).pipe(
    Layer.provideMerge(connectionsLayer),
    Layer.provideMerge(mcpServersLayer),
    Layer.provideMerge(safeStorageLayer),
    Layer.provideMerge(billingLayer),
    Layer.provideMerge(workspacesLayer),
    Layer.provideMerge(BackgroundWork.layer),
    Layer.provideMerge(
      Layer.mergeAll(
        ChatStream.layer,
        Db.layer,
        Emails.layer,
        GitHub.layer,
        PostHog.layer,
        Publisher.layer,
        SessionActivity.layer,
        Stripe.layer
      ).pipe(
        Layer.provideMerge(Resend.layer),
        Layer.provideMerge(RateLimiter.layer),
        Layer.provideMerge(RateLimiter.layerStoreRedis()),
        Layer.provideMerge(redisLayer),
        Layer.provideMerge(FetchHttpClient.layer),
        Layer.provideMerge(loggerLayer),
        Layer.provideMerge(tracingLayer),
        Layer.provideMerge(ApiConfig.layer)
      )
    ),
    Layer.provide(envProvider)
  )
)

export const services = await runtime.context()
