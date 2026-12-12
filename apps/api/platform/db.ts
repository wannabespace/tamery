import { PgClient } from '@effect/sql-pg'
import { relations } from '@tamery/db'
import { env } from '@tamery/db/env'
import { EffectDrizzleQueryError } from 'drizzle-orm/effect-core'
import * as PgDrizzle from 'drizzle-orm/effect-postgres'
import type { EffectPgDatabase } from 'drizzle-orm/effect-postgres'
import { Context, Effect, Layer, Redacted, Stream } from 'effect'
import { isSqlError } from 'effect/sql/SqlError'
import type { SqlError } from 'effect/sql/SqlError'

export type DatabaseFailure = EffectDrizzleQueryError | SqlError

const isDatabaseFailure = (error: unknown): error is DatabaseFailure =>
  error instanceof EffectDrizzleQueryError || isSqlError(error)

export class Db extends Context.Service<
  Db,
  EffectPgDatabase<typeof relations>
>()('platform/Db') {
  static readonly layer = Layer.effect(
    this,
    PgDrizzle.makeWithDefaults({ relations })
  ).pipe(
    Layer.provide(
      PgClient.layer({
        acquireTimeout: '10 seconds',
        url: Redacted.make(env.DATABASE_URL),
      })
    )
  )

  static readonly orDie = <A, E, R>(effect: Effect.Effect<A, E, R>) =>
    Effect.catchIf(
      effect,
      (error): error is Extract<E, DatabaseFailure> => isDatabaseFailure(error),
      Effect.die
    )

  static readonly orDieStream = <A, E, R>(stream: Stream.Stream<A, E, R>) =>
    Stream.catchIf(
      stream,
      (error): error is Extract<E, DatabaseFailure> => isDatabaseFailure(error),
      Stream.die
    )
}
