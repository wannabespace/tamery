import type { Effect } from 'effect'
import { Exit } from 'effect'
import { createStore } from 'seitu'

import type { OperationKind, RowEstimate } from '~/core/agent/database'
import type { Connection } from '~/core/connection/sync'
import { notifications } from '~/lib/notifications'
import { posthog } from '~/lib/posthog'
import { runtime } from '~/lib/runtime'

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

const request = async ({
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
}) => {
  signal.throwIfAborted()
  const id = crypto.randomUUID()
  const decided = new AbortController()
  const estimated = runtime
    .runPromiseExit(estimate, {
      signal: AbortSignal.any([signal, decided.signal]),
    })
    .then((exit) => {
      const result: RowEstimate = Exit.isSuccess(exit)
        ? exit.value
        : { kind: 'failed' }
      store.set(({ pending }) => ({
        pending: pending.map((item) =>
          item.id === id ? { ...item, estimate: result } : item
        ),
      }))
      return result
    })

  const decision = Promise.withResolvers<boolean>()
  signal.addEventListener(
    'abort',
    () => decision.reject(new Error('The agent stopped waiting.')),
    { once: true }
  )
  store.set(({ pending }) => ({
    pending: [
      ...pending,
      {
        connection,
        decide: decision.resolve,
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

  try {
    const approved = await decision.promise
    posthog.capture('mcp_write_reviewed', {
      approved,
      connection_type: connection.type,
      kind,
    })
    if (!approved) {
      throw new Error('The user declined to run this statement.')
    }
  } finally {
    store.set(({ pending }) => ({
      pending: pending.filter((item) => item.id !== id),
    }))
    decided.abort()
    // WARN: The pool holds one connection: the approved statement must wait for the estimate's rollback.
    await estimated
  }
}

export const approval = { request, store }
