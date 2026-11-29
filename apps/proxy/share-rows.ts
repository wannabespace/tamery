import { MemoryRateLimiter } from '@orpc/ratelimit/memory'
import { ORPCError } from '@orpc/server'
import { Executors } from '@tamery/connection/dialects'
import { Executor } from '@tamery/connection/queries/executor'
import { queryRuntime, runQuery } from '@tamery/connection/queries/executors'
import { coldDialect, toQueryPayload } from '@tamery/connection/queries/kysely'
import { mongoPage, selectPage } from '@tamery/connection/queries/select-page'
import { filterSpellings } from '@tamery/connection/queries/value-binding'
import { toShell } from '@tamery/mongo/shell'
import { fromWire } from '@tamery/mongo/values'
import { Dialect, isSqlDialect } from '@tamery/shared/enums/connection-type'
import type { ShareRefresh } from '@tamery/shared/enums/share-refresh'
import { SHARE_REFRESH_MS } from '@tamery/shared/enums/share-refresh'
import type { ShareView } from '@tamery/shared/share'
import { Effect } from 'effect'
import { LRUCache } from 'lru-cache'

import { assertReachable } from '~/public-host'

const MAX_CACHED_BYTES = 64 * 1024 * 1024
const DATABASE_READS_PER_MINUTE = 60

interface ShareRead {
  connectionString: string
  dialect: Dialect
  limit: number
  offset: number
  view: ShareView
}

// WARN: The executor orders columns by each document's own keys, but a viewer reads rows positionally.
const readMongoRows = async (read: ShareRead) => {
  await assertReachable(read.connectionString)
  const pipeline = mongoPage({
    columnTypes: read.view.columnTypes,
    filters: read.view.filters,
    limit: read.limit,
    offset: read.offset,
    orderBy: read.view.orderBy,
    select: read.view.columns.map(({ id }) => id),
  })
  const { result } = await runQuery(
    queryRuntime,
    Effect.andThen(Executor, (executor) =>
      executor.execute({
        connectionString: read.connectionString,
        query: `db.getCollection(${toShell(read.view.table)}).aggregate(${toShell(pipeline)})`,
      })
    ).pipe(Effect.provide(Executors.get(Dialect.MongoDB)))
  )
  const [set] = result
  const indexOf = new Map(set?.columns.map((column, index) => [column, index]))
  const rows = (set?.rows ?? []).map((row) =>
    read.view.columns.map(({ id }) => {
      const index = indexOf.get(id)
      return index === undefined ? null : fromWire(row[index])
    })
  )
  return { fetchedAt: new Date(), rows }
}

export const readShareRows = async (read: ShareRead) => {
  const { dialect, view } = read
  if (!isSqlDialect(dialect)) {
    return readMongoRows(read)
  }
  // WARN: A stored view is not re-validated here, and a SQL filter would run its author's text on the owner's database.
  if (view.filters.some((filter) => filter.ref.operator === 'sql')) {
    throw new ORPCError('BAD_REQUEST', {
      message: 'A shared view cannot hold a SQL filter',
    })
  }
  await assertReachable(read.connectionString)
  const compiled = selectPage(
    coldDialect(dialect),
    {
      filters: view.filters,
      limit: read.limit,
      offset: read.offset,
      orderBy: view.orderBy,
      schema: view.schema,
      select: view.columns.map(({ id }) => id),
      table: view.table,
    },
    filterSpellings[dialect](view.columnTypes)
  ).compile()
  const { result } = await runQuery(
    queryRuntime,
    Effect.andThen(Executor, (executor) =>
      executor.execute({
        connectionString: read.connectionString,
        ...toQueryPayload(dialect, compiled),
      })
    ).pipe(Effect.provide(Executors.get(dialect)))
  )

  return { fetchedAt: new Date(), rows: result[0]?.rows ?? [] }
}

const databaseReads = new MemoryRateLimiter({
  maxRequests: DATABASE_READS_PER_MINUTE,
  window: 60 * 1000,
})

const pages = new LRUCache<
  string,
  Awaited<ReturnType<typeof readShareRows>>,
  { read: ShareRead; shareId: string }
>({
  fetchMethod: async (_key, stale, { context: { read, shareId } }) => {
    const { success } = await databaseReads.limit(shareId)
    if (!success) {
      if (stale) {
        return stale
      }
      throw new ORPCError('TOO_MANY_REQUESTS')
    }
    return readShareRows(read)
  },
  maxSize: MAX_CACHED_BYTES,
  sizeCalculation: ({ rows }) => JSON.stringify(rows).length,
})

export const readCachedShareRows = (
  share: { id: string; refresh: ShareRefresh; updatedAt: Date },
  read: ShareRead
) =>
  pages.forceFetch(
    JSON.stringify([share.id, share.updatedAt, read.limit, read.offset]),
    {
      context: { read, shareId: share.id },
      ttl: SHARE_REFRESH_MS[share.refresh],
    }
  )
