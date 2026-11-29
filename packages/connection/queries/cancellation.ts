import type { Dialect } from '@tamery/shared/enums/connection-type'
import {
  Cause,
  Context,
  Effect,
  Exit,
  Fiber,
  FiberMap,
  Layer,
  Schema,
} from 'effect'

import type { DriverError } from '../errors/errors'
import { DriverErrorSchema } from '../errors/errors'
import { driverCall } from './driver'

const isDriverError = Schema.is(DriverErrorSchema)

const key = (connectionString: string, queryId: string) =>
  `${connectionString}\n${queryId}`

const make = Effect.gen(function* makeRunningQueries() {
  const running = yield* FiberMap.make<string>()

  // WARN: The caller reads the driver's promise, not the fiber: the driver's own cancel error ("canceling statement due to user request") is the answer, and the connection is free only once that promise settles.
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
    Effect.suspend(() => {
      const pending = start()
      const answer = driverCall(dialect, () => pending)
      if (!queryId) {
        return answer
      }
      const id = key(connectionString, queryId)
      return FiberMap.run(
        running,
        id,
        Effect.promise(() => Promise.allSettled([pending])).pipe(
          Effect.onInterrupt(() => Effect.orDie(cancel))
        ),
        { onlyIfMissing: true }
      ).pipe(
        Effect.andThen((query) =>
          answer.pipe(
            Effect.onInterrupt(() => FiberMap.remove(running, id)),
            Effect.ensuring(Fiber.await(query))
          )
        )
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
