import { Context, Effect, Layer } from 'effect'
import type { Scope } from 'effect'
import type { Pool } from 'pg'

import type { DriverError } from '../../errors/errors'
import { perConnection } from '../../queries/per-connection'

// WARN(contract): `client.ts` loads pg, so it is imported by a pool's first open, never here: this layer sits in every query runtime.
export class PostgresPools extends Context.Service<
  PostgresPools,
  {
    get: (
      connectionString: string
    ) => Effect.Effect<Pool, DriverError, Scope.Scope>
  }
>()('connection/PostgresPools') {
  static readonly layer = Layer.effect(
    this,
    perConnection((connectionString) =>
      Effect.promise(() => import('./client')).pipe(
        Effect.flatMap((client) => client.acquirePool(connectionString))
      )
    ).pipe(Effect.map((get) => ({ get })))
  )
}
