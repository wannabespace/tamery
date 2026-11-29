import { Layer, ManagedRuntime } from 'effect'

import { redis } from '~/lib/redis'
import { stripe } from '~/lib/stripe'
import { billingLayer } from '~/modules/billing'
import { workspacesLayer } from '~/modules/workspaces'
import { machinesLayer } from '~/modules/machines'
import { Db } from '~/platform/db'
import { Redis } from '~/platform/redis'
import { Stripe } from '~/platform/stripe'

export const runtime = ManagedRuntime.make(
  billingLayer.pipe(
    Layer.provideMerge(workspacesLayer),
    Layer.provideMerge(machinesLayer),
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
