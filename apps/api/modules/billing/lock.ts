import { isLockTimeout } from '@tamery/drizzle-effect/errors'
import { sql } from 'drizzle-orm'
import { Effect } from 'effect'
import { Stripe as StripeClient } from 'stripe'

import type { Db } from '~/platform/db'

import { LockTimedOut } from './errors'

// WARN: A call under a database lock holds the lock and a pool connection as long as it runs.
export const STRIPE_UNDER_LOCK = { maxNetworkRetries: 1, timeout: 15_000 }

const LOCK_TIMEOUT = sql`SET LOCAL lock_timeout = '5s'`

const timedOutUnderLock = (defect: unknown) =>
  defect instanceof StripeClient.errors.StripeConnectionError ||
  isLockTimeout(defect)

// WARN: Uninterruptible: a client disconnect between the Stripe call and the database write would change Stripe and not the row. The Stripe and lock timeouts bound it.
export const underLock = <A, E, R>(
  db: Db['Service'],
  run: Effect.Effect<A, E, R>
) =>
  db
    .transaction(() => Effect.andThen(db.execute(LOCK_TIMEOUT), run))
    .pipe(
      Effect.uninterruptible,
      Effect.catchDefect((cause) =>
        timedOutUnderLock(cause)
          ? Effect.fail(new LockTimedOut({ cause }))
          : Effect.die(cause)
      )
    )
