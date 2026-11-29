import { Layer, ManagedRuntime } from 'effect'

import { redis } from '~/lib/redis'
import { stripe } from '~/lib/stripe'
import { billingLayer } from '~/modules/billing'
import { connectionsLayer } from '~/modules/connections'
import { queriesLayer } from '~/modules/queries'
import { Db } from '~/platform/db'
import { Redis } from '~/platform/redis'
import { Stripe } from '~/platform/stripe'

export const runtime = ManagedRuntime.make(
  queriesLayer.pipe(
    Layer.provideMerge(connectionsLayer),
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
