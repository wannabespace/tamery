import { Deferred, Effect, Exit, Fiber } from 'effect'
import { createStore } from 'seitu'

import type { OperationKind, RowEstimate } from '~/core/agent/database'
import { ApprovalAbandoned, StatementDeclined } from '~/core/agent/errors'
import { posthog } from '~/core/analytics/posthog'
import type { Connection } from '~/core/connection/sync'
import { notifications } from '~/core/notifications'
import { untilAborted } from '~/core/runtime/abort'

interface Approval {
  connection: Connection
  decide: (approved: boolean) => void
  estimate: { kind: 'pending' } | RowEstimate
  id: string
  kind: OperationKind
  resourceName: string | null
  sql: string
}

const store = createStore<{ pending: Approval[] }>({ pending: [] })

const request = Effect.fn(function* request({
  connection,
  estimate,
  kind,
  resourceName,
  signal,
  sql,
}: {
  connection: Connection
  estimate: Effect.Effect<RowEstimate>
  kind: OperationKind
  resourceName: string | null
  signal: AbortSignal
  sql: string
}) {
  if (signal.aborted) {
    return yield* Effect.fail(new ApprovalAbandoned())
  }
  const id = crypto.randomUUID()
  const estimated = yield* estimate.pipe(
    Effect.raceFirst(untilAborted(signal)),
    Effect.onExit((exit) =>
      Effect.sync(() => {
        const result: RowEstimate = Exit.isSuccess(exit)
          ? exit.value
          : { kind: 'failed' }
        store.set(({ pending }) => ({
          pending: pending.map((item) =>
            item.id === id ? { ...item, estimate: result } : item
          ),
        }))
      })
    ),
    Effect.forkDetach({ startImmediately: true })
  )

  const decision = yield* Deferred.make<boolean, ApprovalAbandoned>()
  signal.addEventListener(
    'abort',
    () => Deferred.doneUnsafe(decision, Effect.fail(new ApprovalAbandoned())),
    { once: true }
  )
  store.set(({ pending }) => ({
    pending: [
      ...pending,
      {
        connection,
        decide: (approved) =>
          Deferred.doneUnsafe(decision, Effect.succeed(approved)),
        estimate: { kind: 'pending' },
        id,
        kind,
        resourceName,
        sql,
      },
    ],
  }))
  notifications.notify({
    body: 'Review the statement in Tamery to run or decline it.',
    title: `An agent wants to change ${connection.name}`,
  })

  const approved = yield* Deferred.await(decision).pipe(
    Effect.ensuring(
      Effect.sync(() =>
        store.set(({ pending }) => ({
          pending: pending.filter((item) => item.id !== id),
        }))
      ).pipe(
        // WARN(race): The pool holds one connection: the approved statement must wait for the estimate's rollback.
        Effect.andThen(Fiber.interrupt(estimated))
      )
    )
  )
  posthog.capture('mcp_write_reviewed', {
    approved,
    connection_type: connection.type,
    kind,
  })
  if (!approved) {
    return yield* Effect.fail(new StatementDeclined())
  }
})

export const approval = { request, store }
