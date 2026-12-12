import { ToolCallRefused } from '@tamery/chat/errors'
import { isDriverError } from '@tamery/connection/errors/errors'
import { toQueryFailure } from '@tamery/connection/queries/executor'
import { describeConnectionString } from '@tamery/connection/utils'
import { safeStorage } from '@tamery/shared/ai/safe-storage'
import { toToolOutput } from '@tamery/shared/ai/tool-output'
import { getDialect, isSqlDialect } from '@tamery/shared/enums/connection-type'
import { resolveActiveWorkspace } from '@tamery/shared/workspace'
import {
  additiveOnly,
  destructiveKeywords,
  dialects,
  readsOnly,
  splitStatements,
} from '@tamery/sql'
import { Effect, Redacted } from 'effect'

import { getCollections } from '../collections'
import { AVAILABILITY_LABELS } from '../connection/availability'
import type { Connection } from '../connection/sync'
import type { EngineFailure, EngineTarget } from '../engine'
import { Engine } from '../engine'
import { getRunsOn } from '../machine/runs-on'
import { activeWorkspaceId } from '../storage/preferences'
import { getUnreachableMessage } from './reachability'

interface AgentTarget {
  connectionId: string
  resource: string | null
}

type Statement = AgentTarget & { statement: string }

export type OperationKind = 'destructive' | 'read' | 'write'

const SAFE_STORAGE_REFUSAL =
  'A statement using a safe storage entry runs only in the Tamery desktop app.'

const engineMessage = (failure: EngineFailure) =>
  isDriverError(failure) ? toQueryFailure(failure).message : failure.message

const openResources = (connectionId: string) => {
  const names = getCollections().connectionsResourcesCollection.toArray.flatMap(
    (resource) =>
      resource.connectionId === connectionId && resource.name
        ? [resource.name]
        : []
  )
  return names.length > 0
    ? `Open resources: ${names.join(', ')}.`
    : 'It has no other open resource.'
}

const resolveTarget = Effect.fn(function* resolveTarget({
  connectionId,
  resource: resourceName,
}: AgentTarget) {
  const {
    connectionStringsCollection,
    connectionsCollection,
    connectionsResourcesCollection,
  } = getCollections()
  const connection = connectionsCollection.get(connectionId)
  if (!connection) {
    return yield* new ToolCallRefused({
      message: `Connection "${connectionId}" not found. Call list_connections for valid ids.`,
    })
  }
  const unreachable = getUnreachableMessage(connection)
  if (unreachable) {
    return yield* new ToolCallRefused({
      message: `Open "${connection.name}" on this iPhone first. ${unreachable}`,
    })
  }
  if (
    resourceName &&
    !connectionsResourcesCollection.toArray.some(
      (item) => item.connectionId === connectionId && item.name === resourceName
    )
  ) {
    return yield* new ToolCallRefused({
      message: `"${connection.name}" has no open resource "${resourceName}". ${openResources(connectionId)} The user can open another in Tamery.`,
    })
  }
  const runsOn = getRunsOn(connectionId)
  if (
    runsOn.kind === 'unknown' ||
    (runsOn.kind === 'machine' && !runsOn.pairing)
  ) {
    const { detail } =
      AVAILABILITY_LABELS[
        runsOn.kind === 'unknown' ? 'resolving' : 'needs-machine'
      ]
    return yield* new ToolCallRefused({
      message: `Open "${connection.name}" on this iPhone first. ${detail}`,
    })
  }
  if (runsOn.kind === 'machine' && runsOn.pairing) {
    return {
      connection,
      target: {
        connectionId,
        machine: runsOn.pairing,
        resourceName,
        type: connection.type,
      } satisfies EngineTarget,
    }
  }
  const connectionString = yield* connectionStringsCollection.utils
    .decrypt(connectionId)
    .pipe(
      Effect.mapError(
        () =>
          new ToolCallRefused({
            message: `"${connection.name}" is not available on this iPhone.`,
          })
      )
    )
  return {
    connection,
    target: {
      connectionId,
      connectionString,
      resourceName:
        resourceName ??
        describeConnectionString(Redacted.value(connectionString))
          .defaultResourceName,
      syncType: connection.syncType,
      type: connection.type,
    },
  }
})

const getSpec = (connection: Connection) => {
  const dialect = getDialect(connection.type)
  return isSqlDialect(dialect) ? { dialect, spec: dialects[dialect] } : null
}

const checkWrite = Effect.fn(function* checkWrite(
  sql: string,
  connection: Connection
) {
  const language = getSpec(connection)
  if (!language) {
    return yield* new ToolCallRefused({
      message: 'This engine does not run on an iPhone.',
    })
  }
  if (splitStatements(sql, language.spec).length !== 1) {
    return yield* new ToolCallRefused({
      message:
        'Run one statement at a time, or wrap several in BEGIN … COMMIT to run them together (not on ClickHouse, which has no transactions).',
    })
  }
  if (safeStorage.names(sql).length > 0) {
    return yield* new ToolCallRefused({ message: SAFE_STORAGE_REFUSAL })
  }
  return language
})

const run = Effect.fn(function* run({
  readOnly,
  sql,
  target,
}: {
  readOnly: boolean
  sql: string
  target: EngineTarget
}) {
  const engine = yield* Engine
  const { result } = yield* engine
    .execute(target, { query: sql, readOnly })
    .pipe(
      Effect.mapError(
        (failure) => new ToolCallRefused({ message: engineMessage(failure) })
      )
    )
  return toToolOutput(result)
})

export const phoneDatabase = {
  checkWrite: Effect.fn(function* checkWriteStatement({
    connectionId,
    statement,
  }: Statement) {
    const connection = getCollections().connectionsCollection.get(connectionId)
    if (connection) {
      yield* checkWrite(statement, connection)
    }
  }),
  connections: () => {
    const {
      connectionsCollection,
      connectionsResourcesCollection,
      workspacesCollection,
    } = getCollections()
    const workspace = resolveActiveWorkspace(
      workspacesCollection.toArray,
      activeWorkspaceId.get()
    )
    return connectionsCollection.toArray
      .filter((connection) => connection.workspaceId === workspace?.id)
      .map(({ id, label, name, type }) => ({
        id,
        label,
        name,
        resources: connectionsResourcesCollection.toArray.flatMap((resource) =>
          resource.connectionId === id && resource.name ? [resource.name] : []
        ),
        type,
      }))
  },
  prepareRead: Effect.fn(function* prepareRead({
    statement: sql,
    ...agentTarget
  }: Statement) {
    const { connection, target } = yield* resolveTarget(agentTarget)
    const language = getSpec(connection)
    if (!language) {
      return yield* new ToolCallRefused({
        message: 'This engine does not run on an iPhone.',
      })
    }
    if (safeStorage.names(sql).length > 0) {
      return yield* new ToolCallRefused({ message: SAFE_STORAGE_REFUSAL })
    }
    if (!readsOnly(sql, language.spec)) {
      return yield* new ToolCallRefused({
        message:
          'Only one read-only statement (SELECT, WITH, SHOW, DESCRIBE or EXPLAIN) runs at a time.',
      })
    }
    return {
      connection,
      kind: 'read' as OperationKind,
      run: run({ readOnly: true, sql, target }),
    }
  }),
  prepareWrite: Effect.fn(function* prepareWrite({
    statement: sql,
    ...agentTarget
  }: Statement) {
    const { connection, target } = yield* resolveTarget(agentTarget)
    const { spec } = yield* checkWrite(sql, connection)
    let kind: OperationKind = readsOnly(sql, spec) ? 'read' : 'write'
    if (destructiveKeywords(sql, spec).length > 0) {
      kind = 'destructive'
    }
    return {
      additive: additiveOnly(sql, spec),
      connection,
      kind,
      run: run({ readOnly: false, sql, target }),
    }
  }),
}
