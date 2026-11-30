import { ChatStream } from '@tamery/ai/features'
import { Layer, ManagedRuntime } from 'effect'

import { redis } from '~/lib/redis'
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
import { safeStorageLayer } from '~/modules/safe-storage'
import { sharesLayer } from '~/modules/shares'
import { workspacesLayer } from '~/modules/workspaces'
import { BackgroundWork } from '~/platform/background'
import { Db } from '~/platform/db'
import { Redis } from '~/platform/redis'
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
    Layer.provideMerge(safeStorageLayer),
    Layer.provideMerge(billingLayer),
    Layer.provideMerge(workspacesLayer),
    Layer.provideMerge(
      Layer.mergeAll(
        BackgroundWork.layer,
        ChatStream.layer,
        Db.layer,
        Layer.succeed(Redis, redis),
        Layer.succeed(Stripe, stripe)
      )
    )
  )
)

export const services = await runtime.context()
