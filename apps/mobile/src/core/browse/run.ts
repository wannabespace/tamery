import { isDriverError } from '@tamery/connection/errors/errors'
import type { QueryExecuteResult } from '@tamery/connection/queries'
import { toQueryFailure } from '@tamery/connection/queries/executor'
import type { Redacted } from 'effect'
import { Effect, Predicate, Result } from 'effect'

import { posthog } from '../analytics/posthog'
import { getCollections } from '../collections'
import { AVAILABILITY_LABELS } from '../connection/availability'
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
import { MachineFailed, MachineUnreachable } from '../machine/errors'
import { getRunsOn } from '../machine/runs-on'
import { isOnline } from '../network/online'
import { runtime } from '../runtime'
import { RunFailed } from './errors'

const isEngineFailure = (failure: unknown): failure is EngineFailure =>
  isDriverError(failure) ||
  failure instanceof NotOnPhone ||
  failure instanceof PrivateCertificateUnsupported ||
  failure instanceof ProxyRefused ||
  failure instanceof ProxyUnreachable ||
  failure instanceof MachineFailed ||
  failure instanceof MachineUnreachable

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
  const diagnosis = isEngineFailure(failure)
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

const toDeviceTarget = Effect.fn(function* toDeviceTarget(
  connection: Connection,
  resourceName: string | null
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
  return {
    connectionId: connection.id,
    connectionString: secrets.success,
    resourceName,
    syncType: connection.syncType,
    type: connection.type,
  } satisfies EngineTarget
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
  const runsOn = getRunsOn(connection.id)
  if (
    runsOn.kind === 'unknown' ||
    (runsOn.kind === 'machine' && !runsOn.pairing)
  ) {
    const { detail, label } =
      AVAILABILITY_LABELS[
        runsOn.kind === 'unknown' ? 'resolving' : 'needs-machine'
      ]
    return yield* new RunFailed({
      hint: detail,
      message: detail,
      offline: false,
      title: label,
    })
  }
  const target: EngineTarget =
    runsOn.kind === 'machine' && runsOn.pairing
      ? {
          connectionId: connection.id,
          machine: runsOn.pairing,
          resourceName,
          type: connection.type,
        }
      : yield* toDeviceTarget(connection, resourceName)
  const engine = yield* Engine
  const queryId = crypto.randomUUID()
  return yield* engine
    .execute(target, { query, queryId, readOnly, values })
    .pipe(
      Effect.onInterrupt(() => Effect.ignore(engine.cancel(target, queryId))),
      Effect.catch((error) =>
        Effect.andThen(
          toRunFailed(
            error,
            connection,
            target.machine ? null : target.connectionString
          ),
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
