import { logDriverError } from '@tamery/shared/sanitize-log'
import { toError } from '@tamery/shared/utils'
import { sql } from 'drizzle-orm'
import { Cause, Effect } from 'effect'
import { Hono } from 'hono'

import { Db } from '~/platform/db'
import { runtime } from '~/runtime'

const checkDatabase = Effect.andThen(Db, (db) =>
  db.use((query) => query.execute(sql`select 1`))
).pipe(
  Effect.as(true),
  Effect.catchCause((cause) =>
    Effect.sync(() => {
      logDriverError(toError(Cause.squash(cause)))
      return false
    })
  )
)

export const healthRouter = new Hono().get('/', async (c) => {
  if (!(await runtime.runPromise(checkDatabase))) {
    // WARN: Public route: the driver's message can name the database host.
    return c.json({ status: 'error' }, 500)
  }

  return c.json({ status: 'ok' })
})
