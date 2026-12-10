import { isDriverError } from '@tamery/connection/errors/errors'
import type { QueryExecuteResult } from '@tamery/connection/queries'
import { toQueryFailure } from '@tamery/connection/queries/executor'
import type { Redacted } from 'effect'
import { Effect, Predicate, Result } from 'effect'

import { posthog } from '../analytics/posthog'
import { getCollections } from '../collections'
import type { Connection } from '../connection/sync'
import type { EngineFailure, EngineTarget } from '../engine'
import {
  diagnoseFailure,
  Engine,
  NotOnPhone,
  PrivateCertificateUnsupported,
  ProxyRefused,
  ProxyUnreachable,
} from '../engine'
import { isOnline } from '../network/online'
import { runtime } from '../runtime'
import { RunFailed } from './errors'

const isEngineFailure = (failure: unknown): failure is EngineFailure =>
  isDriverError(failure) ||
  failure instanceof NotOnPhone ||
  failure instanceof PrivateCertificateUnsupported ||
  failure instanceof ProxyRefused ||
  failure instanceof ProxyUnreachable

const toMessage = (failure: unknown) => {
  if (isDriverError(failure)) {
    return toQueryFailure(failure).message
  }
  return Predicate.hasProperty(failure, 'message') &&
    typeof failure.message === 'string'
    ? failure.message
    : 'Something went wrong.'
}

const toRunFailed = Effect.fn(function* toRunFailed(
  failure: unknown,
  connection: Connection,
  connectionString: Redacted.Redacted<string> | null
) {
  const online = yield* isOnline
  const diagnosis =
    connectionString && isEngineFailure(failure)
      ? diagnoseFailure(failure, connectionString, { online })
      : null
  const message = toMessage(failure)
  if (diagnosis) {
    void posthog.capture('connection_failed', {
      db_type: connection.type,
      offline: diagnosis.offline === true,
    })
  }
  return new RunFailed({
    hint: diagnosis?.hint ?? message,
    message,
    offline: diagnosis?.offline === true,
    title: diagnosis?.title ?? "Couldn't run this",
  })
})

interface RunInput {
  query: string
  readOnly?: boolean
  resourceName: string | null
  values?: unknown[]
}

export const execute = Effect.fn(function* execute(
  connection: Connection,
  { query, readOnly, resourceName, values }: RunInput
) {
  const secrets = yield* Effect.result(
    getCollections().connectionStringsCollection.utils.decrypt(connection.id)
  )
  if (Result.isFailure(secrets)) {
    return yield* Effect.andThen(
      toRunFailed(secrets.failure, connection, null),
      Effect.fail
    )
  }
  const target = {
    connectionId: connection.id,
    connectionString: secrets.success,
    resourceName,
    syncType: connection.syncType,
    type: connection.type,
  } satisfies EngineTarget
  const engine = yield* Engine
  const queryId = crypto.randomUUID()
  return yield* engine
    .execute(target, { query, queryId, readOnly, values })
    .pipe(
      Effect.onInterrupt(() => Effect.ignore(engine.cancel(target, queryId))),
      Effect.catch((error) =>
        Effect.andThen(
          toRunFailed(error, connection, secrets.success),
          Effect.fail
        )
      )
    )
})

export const runQuery = async (
  connection: Connection,
  input: RunInput,
  signal: AbortSignal
): Promise<QueryExecuteResult> => {
  const result = await runtime.runPromise(
    Effect.result(execute(connection, input)),
    { signal }
  )
  if (Result.isFailure(result)) {
    throw result.failure
  }
  return result.success
}
