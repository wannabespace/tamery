import { sql } from 'drizzle-orm'
import type { AnyPgColumn } from 'drizzle-orm/pg-core'
import { Effect } from 'effect'

interface Version {
  id: string
  updatedAt: Date
}

/** WARN: One bound array: Postgres refuses a statement with more than 65535 parameters. */
export const idIn = (column: AnyPgColumn, ids: string[]) =>
  sql`${column} = any(${sql.param(ids)}::uuid[])`

export const syncDiff = Effect.fn(function* syncDiff<
  TItem extends { id: string },
  E,
  R,
>(opts: {
  input: readonly Version[]
  queries: {
    versions: Effect.Effect<Version[], E, R>
    rows: (ids: string[]) => Effect.Effect<TItem[], E, R>
  }
}) {
  const clientVersions = new Map(
    opts.input.map((item) => [item.id, item.updatedAt])
  )
  const versions = yield* opts.queries.versions
  const changedIds = versions
    .filter(({ id, updatedAt }) => {
      const known = clientVersions.get(id)
      // WARN: Devices report the server's own stamp, so any difference is a change; ordering or slack hides edits.
      return !known || updatedAt.getTime() !== known.getTime()
    })
    .map(({ id }) => id)
  const changed =
    changedIds.length > 0 ? yield* opts.queries.rows(changedIds) : []
  const serverIds = new Set(versions.map(({ id }) => id))

  return {
    missingIds: opts.input
      .map(({ id }) => id)
      .filter((id) => !serverIds.has(id)),
    newItems: changed.filter(({ id }) => !clientVersions.has(id)),
    updatedItems: changed.filter(({ id }) => clientVersions.has(id)),
  }
})
