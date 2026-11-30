import { db, relations } from '@tamery/db'
import { drizzle } from '@tamery/drizzle-effect'
import type { Database } from '@tamery/drizzle-effect'
import { logDriverError } from '@tamery/shared/sanitize-log'
import { Context, Layer } from 'effect'

export class Db extends Context.Service<Db, Database<typeof relations>>()(
  'platform/Db'
) {
  static readonly layer = Layer.sync(this, () =>
    drizzle({ client: db.$client, onClientError: logDriverError, relations })
  )
}
