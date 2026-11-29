import { Context } from 'effect'
import type { Effect, Scope } from 'effect'
import type { Pool } from 'pg'

import type { DriverError } from '../../errors/errors'

// WARN: Kept apart from `client.ts`, which loads pg: copy database imports this tag in every desktop query process.
export class PostgresPools extends Context.Service<
  PostgresPools,
  {
    get: (
      connectionString: string
    ) => Effect.Effect<Pool, DriverError, Scope.Scope>
  }
>()('connection/PostgresPools') {}
