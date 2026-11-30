import { NodeRedis } from '@effect/platform-node'
import { ChatStream } from '@tamery/ai/features'
import { Layer, ManagedRuntime } from 'effect'
import { RateLimiter } from 'effect/persistence'

import { env } from '~/env'
import { Emails } from '~/lib/resend'
import { stripe } from '~/lib/stripe'
import { accountLayer } from '~/modules/account'
import { bannerLayer } from '~/modules/banner'
import { billingLayer } from '~/modules/billing'
import { chatLayer } from '~/modules/chat'
import { connectionsLayer } from '~/modules/connections'
import { contactLayer } from '~/modules/contact'
import { machinesLayer } from '~/modules/machines'
import { queriesLayer } from '~/modules/queries'
import { releaseAnnouncementLayer } from '~/modules/release-announcement'
import { sharesLayer } from '~/modules/shares'
import { workspacesLayer } from '~/modules/workspaces'
import { BackgroundWork } from '~/platform/background'
import { Db } from '~/platform/db'
import { Publisher } from '~/platform/publisher'
import { Stripe } from '~/platform/stripe'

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
    Layer.provideMerge(billingLayer),
    Layer.provideMerge(workspacesLayer),
    Layer.provideMerge(BackgroundWork.layer),
    Layer.provideMerge(
      Layer.mergeAll(
        ChatStream.layer,
        Db.layer,
        Emails.layer,
        Publisher.layer,
        Layer.succeed(Stripe, stripe)
      ).pipe(
        Layer.provideMerge(RateLimiter.layer),
        Layer.provideMerge(RateLimiter.layerStoreRedis()),
        Layer.provideMerge(
          NodeRedis.layer({
            socket: env.REDIS_CA ? { ca: env.REDIS_CA, tls: true } : undefined,
            url: env.REDIS_URL,
          })
        )
      )
    )
  )
)

export const services = await runtime.context()
