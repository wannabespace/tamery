import { db, relations } from '@tamery/db'
import { drizzle } from '@tamery/drizzle-effect'
import type { Database } from '@tamery/drizzle-effect'
import { logDriverError } from '@tamery/shared/sanitize-log'
import { Context, Effect, Layer } from 'effect'

export class Db extends Context.Service<Db, Database<typeof relations>>()(
  'platform/Db'
) {
  // WARN: Releasing it ends @tamery/db's one pool, Better Auth's too: build it once per process, released only on the way out (runtime.dispose, a script's provide), never per request or test case.
  static readonly layer = Layer.effect(
    this,
    Effect.acquireRelease(
      Effect.sync(() =>
        drizzle({
          client: db.$client,
          onClientError: logDriverError,
          relations,
        })
      ),
      () => Effect.promise(() => db.$client.end())
    )
  )
}
