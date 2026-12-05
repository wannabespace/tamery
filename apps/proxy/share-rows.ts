import { Executors } from '@tamery/connection/dialects'
import {
  deprecatedRoundingJsonCast,
  MysqlJsonCast,
} from '@tamery/connection/dialects/mysql/deprecated-json-cast'
import { Executor } from '@tamery/connection/queries/executor'
import { coldDialect, toQueryPayload } from '@tamery/connection/queries/kysely'
import { mongoPage, selectPage } from '@tamery/connection/queries/select-page'
import { filterSpellings } from '@tamery/connection/queries/value-binding'
import { toShell } from '@tamery/mongo/shell'
import { fromWire } from '@tamery/mongo/values'
import { Dialect, isSqlDialect } from '@tamery/shared/enums/connection-type'
import type { ShareRefresh } from '@tamery/shared/enums/share-refresh'
import { SHARE_REFRESH_MS } from '@tamery/shared/enums/share-refresh'
import type { ShareView } from '@tamery/shared/share'
import { Context, Duration, Effect, Layer, RcMap } from 'effect'
import { RateLimiter } from 'effect/persistence'
import { LRUCache } from 'lru-cache'
import type { TypeCast } from 'mysql2'

import {
  ShareUnreadable,
  SqlFilterInShare,
  TooManyDatabaseReads,
} from '~/errors'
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

const execute = (
  dialect: Dialect,
  args: Parameters<(typeof Executor.Service)['execute']>[0]
) =>
  Effect.andThen(Executor, (executor) =>
    executor.execute({ ...args, queryId: crypto.randomUUID() })
  ).pipe(Effect.provide(Executors.get(dialect)))

// WARN(engine): The executor orders columns by each document's own keys, but a viewer reads rows positionally.
const readMongoRows = Effect.fn(function* readMongoRows(read: ShareRead) {
  yield* assertReachable(read.connectionString)
  const pipeline = mongoPage({
    columnTypes: read.view.columnTypes,
    filters: read.view.filters,
    limit: read.limit,
    offset: read.offset,
    orderBy: read.view.orderBy,
    select: read.view.columns.map(({ id }) => id),
  })
  const { result } = yield* execute(Dialect.MongoDB, {
    connectionString: read.connectionString,
    query: `db.getCollection(${toShell(read.view.table)}).aggregate(${toShell(pipeline)})`,
  })
  const [set] = result
  const indexOf = new Map(set?.columns.map((column, index) => [column, index]))
  const rows = (set?.rows ?? []).map((row) =>
    read.view.columns.map(({ id }) => {
      const index = indexOf.get(id)
      return index === undefined ? null : fromWire(row[index])
    })
  )
  return { fetchedAt: new Date(), rows }
})

const readShareRows = Effect.fn(function* readShareRows(read: ShareRead) {
  const { dialect, view } = read
  if (!isSqlDialect(dialect)) {
    return yield* readMongoRows(read)
  }
  // WARN(security): A stored view is not re-validated here, and a SQL filter would run its author's text on the owner's database.
  if (view.filters.some((filter) => filter.ref.operator === 'sql')) {
    return yield* new SqlFilterInShare()
  }
  yield* assertReachable(read.connectionString)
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
  const { result } = yield* execute(dialect, {
    connectionString: read.connectionString,
    ...toQueryPayload(dialect, compiled),
  })

  return { fetchedAt: new Date(), rows: result[0]?.rows ?? [] }
})

const make = Effect.gen(function* makeShareRows() {
  const context = yield* Effect.context<Executors>()
  const limiter = yield* RateLimiter.RateLimiter
  // WARN(race): Viewers of one page join one read, so only the last viewer to leave may abort it, or one viewer's signal would fail the others.
  const viewers = yield* RcMap.make({
    lookup: (_key: string) => Effect.abortSignal,
  })

  const pages = new LRUCache<
    string,
    Effect.Success<ReturnType<typeof readShareRows>>,
    { jsonCast: TypeCast; read: ShareRead; shareId: string }
  >({
    fetchMethod: (
      _key,
      stale,
      { context: { jsonCast, read, shareId }, signal }
    ) =>
      Effect.runPromiseWith(context)(
        limiter
          .consume({
            key: shareId,
            limit: DATABASE_READS_PER_MINUTE,
            window: Duration.minutes(1),
          })
          .pipe(
            Effect.andThen(readShareRows(read)),
            Effect.provideService(MysqlJsonCast, jsonCast),
            Effect.catchTag('RateLimiterError', () =>
              stale
                ? Effect.succeed(stale)
                : Effect.fail(new TooManyDatabaseReads())
            )
          ),
        { signal }
      ),
    maxSize: MAX_CACHED_BYTES,
    sizeCalculation: ({ rows }) => JSON.stringify(rows).length,
  })

  return {
    read: (read: ShareRead) =>
      readShareRows(read).pipe(Effect.provideContext(context)),
    readCached: (
      share: { id: string; refresh: ShareRefresh; updatedAt: Date },
      read: ShareRead
    ) =>
      Effect.andThen(MysqlJsonCast, (jsonCast) => {
        const key = JSON.stringify([
          share.id,
          share.updatedAt,
          read.limit,
          read.offset,
          jsonCast === deprecatedRoundingJsonCast,
        ])
        return RcMap.get(viewers, key).pipe(
          Effect.andThen((signal) =>
            Effect.tryPromise({
              catch: (cause) =>
                cause instanceof TooManyDatabaseReads
                  ? cause
                  : new ShareUnreadable({ cause }),
              try: () =>
                pages.forceFetch(key, {
                  context: { jsonCast, read, shareId: share.id },
                  signal,
                  ttl: SHARE_REFRESH_MS[share.refresh],
                }),
            })
          ),
          Effect.scoped
        )
      }),
  }
})

export class ShareRows extends Context.Service<
  ShareRows,
  Effect.Success<typeof make>
>()('proxy/ShareRows') {
  static readonly layer = Layer.effect(this, make).pipe(
    Layer.provide(RateLimiter.layer),
    Layer.provide(RateLimiter.layerStoreMemory)
  )
}
