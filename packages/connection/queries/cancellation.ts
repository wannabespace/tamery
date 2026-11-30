import type { Dialect } from '@tamery/shared/enums/connection-type'
import { Cause, Context, Effect, Exit, Fiber, FiberMap, Layer } from 'effect'

import type { DriverError } from '../errors/errors'
import { isDriverError } from '../errors/errors'
import { toDriverError } from '../errors/to-driver-error'
import { driverCall } from './driver'

const key = (connectionString: string, queryId: string) =>
  `${connectionString}\n${queryId}`

const make = Effect.gen(function* makeRunningQueries() {
  const running = yield* FiberMap.make<string>()
  const watch = yield* FiberMap.runtime(running)()

  // WARN: The caller reads the driver's promise, not the fiber: the driver's own cancel error ("canceling statement due to user request") is the answer, and the connection is free only once that promise settles, so an interrupted caller sends the cancel and still waits for it before its scope releases the connection.
  const run = <A>(
    dialect: Dialect,
    {
      cancel,
      connectionString,
      queryId,
    }: {
      cancel: Effect.Effect<void, DriverError>
      connectionString: string
      queryId?: string
    },
    start: () => Promise<A>
  ) =>
    Effect.uninterruptibleMask((restore) => {
      const id = queryId && key(connectionString, queryId)
      // WARN: Checked, started and registered in one synchronous step: a second run of an id that is still running would otherwise take over the first one's cancel.
      if (id && FiberMap.hasUnsafe(running, id)) {
        return Effect.fail(
          toDriverError(dialect, new Error('This query is already running.'))
        )
      }
      const pending = Promise.try(start)
      const settled = Effect.promise(() => Promise.allSettled([pending]))
      const answer = restore(driverCall(dialect, () => pending))
      if (!id) {
        return answer.pipe(Effect.ensuring(settled))
      }
      // WARN: A failed cancel registers the query again: it still runs, so a later cancel must reach it and no other run may take its id.
      let watcher: Fiber.Fiber<void>
      const register = () => {
        watcher = watch(
          id,
          settled.pipe(
            Effect.onInterrupt(() =>
              cancel.pipe(
                Effect.tapError(() => Effect.sync(register)),
                Effect.orDie
              )
            ),
            Effect.asVoid
          )
        )
      }
      register()
      // WARN: The interrupted caller stops its own watcher, never the id's: a run that reused the id after a cancel must keep running.
      return answer.pipe(
        Effect.onInterrupt(() =>
          Effect.suspend(() => Fiber.interrupt(watcher))
        ),
        Effect.ensuring(Effect.suspend(() => Fiber.await(watcher))),
        Effect.ensuring(settled)
      )
    })

  const cancel = Effect.fn(function* cancel({
    connectionString,
    queryId,
  }: {
    connectionString: string
    queryId: string
  }) {
    const query = FiberMap.getUnsafe(running, key(connectionString, queryId))
    if (query._tag === 'None') {
      return
    }
    yield* Fiber.interrupt(query.value)
    const exit = yield* Fiber.await(query.value)
    if (Exit.isFailure(exit) && Cause.hasDies(exit.cause)) {
      const defect = Cause.squash(exit.cause)
      return yield* isDriverError(defect)
        ? Effect.fail(defect)
        : Effect.die(defect)
    }
  })

  return { cancel, run }
})

export class RunningQueries extends Context.Service<
  RunningQueries,
  Effect.Success<typeof make>
>()('connection/RunningQueries') {
  static readonly layer = Layer.effect(this, make)
}
