import { sql } from 'drizzle-orm'
import { EffectDrizzleQueryError } from 'drizzle-orm/effect-core'
import { Cause, Effect } from 'effect'
import { isSqlError } from 'effect/sql/SqlError'
import { Stripe as StripeClient } from 'stripe'

import { Db } from '~/platform/db'

import { LockTimedOut } from './errors'

export const STRIPE_UNDER_LOCK = { maxNetworkRetries: 1, timeout: 15_000 }

const LOCK_TIMEOUT = sql`SET LOCAL lock_timeout = '5s'`

const isLockTimeout = (error: unknown) => {
  const failure =
    error instanceof EffectDrizzleQueryError && Cause.isCause(error.cause)
      ? Cause.squash(error.cause)
      : error
  return isSqlError(failure) && failure.reason._tag === 'LockTimeoutError'
}

// WARN(race): Uninterruptible: a client disconnect between the Stripe call and the database write would change Stripe and not the row.
export const underLock = <A, E, R>(
  db: Db['Service'],
  run: Effect.Effect<A, E, R>
) =>
  db
    .transaction(() => Effect.andThen(db.execute(LOCK_TIMEOUT), run))
    .pipe(
      Db.orDie,
      Effect.uninterruptible,
      Effect.catchDefect((cause) =>
        cause instanceof StripeClient.errors.StripeConnectionError ||
        isLockTimeout(cause)
          ? Effect.fail(new LockTimedOut({ cause }))
          : Effect.die(cause)
      )
    )
