import { Deferred, Effect, Predicate, Schedule, Stream } from 'effect'

export type SyncMessage<T> =
  | { type: 'insert'; value: T }
  | { type: 'update'; value: T }
  | { type: 'delete'; key: string }

const RETRY = Schedule.min([
  Schedule.exponential('2 seconds'),
  Schedule.spaced('30 seconds'),
])
const RESUBSCRIBE = Schedule.spaced('1 second')

interface SyncLoopOptions<T extends { updatedAt: Date }, R> {
  collection: {
    _state: { syncedData: { values: () => Iterable<T> } }
    toArrayWhenReady: () => Promise<unknown>
  }
  events: Stream.Stream<SyncMessage<T>, unknown, R>
  firstSync: Deferred.Deferred<undefined>
  getKey: (item: T) => string
  isOnline: () => boolean
  onUnauthorized?: () => void
  report: (failure: unknown) => void
  restartOn?: Effect.Effect<unknown>
  sync: (
    rows: { id: string; updatedAt: Date }[]
  ) => Effect.Effect<readonly SyncMessage<T>[], unknown, R>
  waitOnline: Effect.Effect<unknown>
  writeItems: (items: readonly SyncMessage<T>[]) => void
}

export const syncLoop = <T extends { updatedAt: Date }, R>(
  options: SyncLoopOptions<T, R>
) => {
  const subscribe = Effect.suspend(() => {
    let buffered: SyncMessage<T>[] | null = []
    const catchUp = Effect.tryPromise({
      catch: (error) => error,
      try: () => options.collection.toArrayWhenReady(),
    }).pipe(
      // WARN(race): Server versions, not visible rows: pending inserts, edits and deletes would otherwise race the outbox.
      Effect.andThen(() =>
        options.sync(
          [...options.collection._state.syncedData.values()].map((item) => ({
            id: options.getKey(item),
            updatedAt: item.updatedAt,
          }))
        )
      ),
      Effect.andThen((messages) =>
        Effect.sync(() => options.writeItems(messages))
      ),
      Effect.ensuring(
        Effect.andThen(
          Effect.sync(() => {
            options.writeItems(buffered ?? [])
            buffered = null
          }),
          Deferred.succeed(options.firstSync, undefined)
        )
      )
    )
    const events = Stream.runForEach(options.events, (item) =>
      Effect.sync(() => {
        if (buffered) {
          buffered.push(item)
        } else {
          options.writeItems([item])
        }
      })
    )
    return Effect.all([catchUp, events], {
      concurrency: 'unbounded',
      discard: true,
    })
  })

  const online = Effect.suspend(() =>
    options.isOnline()
      ? Effect.void
      : Effect.andThen(
          Deferred.succeed(options.firstSync, undefined),
          options.waitOnline
        )
  )
  const attempt = Effect.andThen(online, subscribe)

  return (
    options.restartOn ? Effect.raceFirst(attempt, options.restartOn) : attempt
  ).pipe(
    // WARN(engine): A throw from a TanStack DB write is a defect, which `retry` skips: fail it, or one bad batch ends sync for good.
    Effect.catchDefect((defect) => Effect.fail(defect)),
    Effect.tapError((failure) =>
      Effect.sync(() => {
        if (Predicate.isTagged(failure, 'Unauthorized')) {
          options.onUnauthorized?.()
        } else if (options.isOnline()) {
          options.report(failure)
        }
      })
    ),
    Effect.retry({
      schedule: RETRY,
      while: (failure) => !Predicate.isTagged(failure, 'Unauthorized'),
    }),
    Effect.repeat(RESUBSCRIBE)
  )
}

interface SqlDatabase {
  all: (sql: string) => Promise<readonly { name: string }[]>
  run: (sql: string) => Promise<unknown>
}

// WARN(sync): Only the tables the persistence library registers for collections: its bookkeeping tables stay, or its collections stop loading.
export const deleteCollectionRows = async (database: SqlDatabase) => {
  const [registry] = await database.all(
    "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'collection_registry'"
  )
  if (!registry) {
    return
  }
  const tables = await database.all(
    `SELECT name FROM sqlite_master WHERE type = 'table' AND name IN (
       SELECT table_name FROM collection_registry
       UNION ALL SELECT tombstone_table_name FROM collection_registry
     )`
  )
  for (const { name } of tables) {
    // oxlint-disable-next-line no-await-in-loop -- statements run on a single SQLite connection
    await database.run(`DELETE FROM "${name}"`)
  }
}
