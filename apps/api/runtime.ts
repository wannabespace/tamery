import { Layer, ManagedRuntime } from 'effect'

import { redis } from '~/lib/redis'
import { stripe } from '~/lib/stripe'
import { accountLayer } from '~/modules/account'
import { bannerLayer } from '~/modules/banner'
import { billingLayer } from '~/modules/billing'
import { contactLayer } from '~/modules/contact'
import { releaseAnnouncementLayer } from '~/modules/release-announcement'
import { Db } from '~/platform/db'
import { Redis } from '~/platform/redis'
import { Stripe } from '~/platform/stripe'

export const runtime = ManagedRuntime.make(
  Layer.mergeAll(
    accountLayer,
    bannerLayer,
    contactLayer,
    releaseAnnouncementLayer
  ).pipe(
    Layer.provideMerge(billingLayer),
    Layer.provideMerge(
      Layer.mergeAll(
        Db.layer,
        Layer.succeed(Redis, redis),
        Layer.succeed(Stripe, stripe)
      )
    )
  )
)

export const services = await runtime.context()
