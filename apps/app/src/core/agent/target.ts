import { ToolCallRefused } from '@tamery/chat/errors'
import type {
  DefaultError,
  QueryExecuteOptions,
  QueryKey,
} from '@tanstack/react-query'
import { Effect } from 'effect'

import { queryClient } from '~/core/api/query-client'
import { getCollections } from '~/core/collections'
import { fetchingConfig } from '~/core/connection/fetching-config'
import type { Connection } from '~/core/connection/sync'
import {
  getConnectionRunsOn,
  getMachineRoute,
} from '~/core/runtime/machine/pairing'

const AGENT_STALE_TIME = 5000

export const OWN_DATABASE = null

export interface AgentTarget {
  connectionId: string
  resource: string | typeof OWN_DATABASE
}

export const fetchForAgent = <
  TQueryFnData,
  TError = DefaultError,
  TData = TQueryFnData,
  TQueryKey extends QueryKey = QueryKey,
>(
  options: QueryExecuteOptions<
    TQueryFnData,
    TError,
    TData,
    TQueryFnData,
    TQueryKey
  >
) =>
  Effect.promise(() =>
    queryClient.query({ ...options, staleTime: AGENT_STALE_TIME })
  )

export const getResources = (connectionId: string) =>
  getCollections().connectionsResourcesCollection.toArray.flatMap((resource) =>
    resource.connectionId === connectionId && resource.name
      ? [resource.name]
      : []
  )

const openResources = (connection: Connection) => {
  const resources = getResources(connection.id)
  return resources.length > 0
    ? `Its open resources: ${resources.join(', ')}.`
    : `Ask the user to open one of its resources in Tamery.`
}

export const resolveTarget = Effect.fn(function* resolveTarget({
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
    return yield* Effect.fail(
      new ToolCallRefused({
        message: `Connection "${connectionId}" not found. Call list_connections for valid ids.`,
      })
    )
  }

  const connectionString = connectionStringsCollection.get(connectionId) ?? null
  const { canSend, reason } = fetchingConfig(connection, {
    runsOn: getConnectionRunsOn(connectionId),
    machine: getMachineRoute(connectionId),
    connectionString,
  })
  if (!canSend) {
    return yield* Effect.fail(
      new ToolCallRefused({
        message: reason
          ? `Open "${connection.name}" in Tamery. ${reason}`
          : `Open "${connection.name}" in Tamery first.`,
      })
    )
  }

  const name =
    resourceName === OWN_DATABASE
      ? (connectionString?.defaultResourceName ?? null)
      : resourceName
  const resource = connectionsResourcesCollection.toArray.find(
    (item) => item.connectionId === connectionId && item.name === name
  )
  if (resourceName && !resource) {
    return yield* Effect.fail(
      new ToolCallRefused({
        message: `"${connection.name}" has no open resource "${resourceName}". ${openResources(connection)} The user can open another in Tamery.`,
      })
    )
  }

  return { connection, resource }
})

export const resolveResource = Effect.fn(function* resolveResource(
  target: AgentTarget
) {
  const { connection, resource } = yield* resolveTarget(target)
  if (!resource) {
    return yield* Effect.fail(
      new ToolCallRefused({
        message: `Pass a resource for "${connection.name}". ${openResources(connection)}`,
      })
    )
  }
  return { connection, resource }
})
