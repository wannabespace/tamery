import { sql } from 'drizzle-orm'
import type { AnyPgColumn } from 'drizzle-orm/pg-core'

interface Version {
  id: string
  updatedAt: Date
}

/** WARN: One bound array: Postgres refuses a statement with more than 65535 parameters. */
export const idIn = (column: AnyPgColumn, ids: string[]) =>
  sql`${column} = any(${sql.param(ids)}::uuid[])`

export const syncDiff = async <TItem extends { id: string }>(opts: {
  input: Version[]
  queries: {
    versions: () => Promise<Version[]>
    rows: (ids: string[]) => Promise<TItem[]>
  }
}) => {
  const clientVersions = new Map(
    opts.input.map((item) => [item.id, item.updatedAt])
  )
  const versions = await opts.queries.versions()
  const changedIds = versions
    .filter(({ id, updatedAt }) => {
      const known = clientVersions.get(id)
      // WARN: Devices report the server's own stamp, so any difference is a change; ordering or slack hides edits.
      return !known || updatedAt.getTime() !== known.getTime()
    })
    .map(({ id }) => id)
  const changed =
    changedIds.length > 0 ? await opts.queries.rows(changedIds) : []
  const serverIds = new Set(versions.map(({ id }) => id))

  return {
    missingIds: opts.input
      .map(({ id }) => id)
      .filter((id) => !serverIds.has(id)),
    newItems: changed.filter(({ id }) => !clientVersions.has(id)),
    updatedItems: changed.filter(({ id }) => clientVersions.has(id)),
  }
}
