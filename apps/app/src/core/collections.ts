import { silently } from '@tamery/shared/utils'
import type { OfflineExecutor } from '@tanstack/offline-transactions'
import {
  NonRetriableError,
  startOfflineExecutor,
} from '@tanstack/offline-transactions'
import { getRouteApi } from '@tanstack/react-router'
import { Effect, Predicate } from 'effect'

import { createConnectionStringsCollection } from '~/core/connection/connection-strings'
import {
  createConnectionsCollection,
  createConnectionsResourcesCollection,
} from '~/core/connection/sync'
import {
  createConnectionMachinesCollection,
  createMachinesCollection,
} from '~/core/runtime/machine/sync'
import type { AppServices } from '~/core/runtime/runtime'
import { runtime } from '~/core/runtime/runtime'
import { createSchemaNotesCollection } from '~/core/schema-notes/sync'
import { createWorkspacesCollection } from '~/core/workspace/sync'
import {
  createChatsCollection,
  createChatsMessagesCollection,
  createChatsMessagesPartsCollection,
} from '~/modules/chat/sync'
import { createQueriesCollection } from '~/modules/runner/sync'
import { isServerError } from '~/utils/error'

const createCollections = () => {
  const connectionsResourcesCollection = createConnectionsResourcesCollection()
  const connectionStringsCollection = createConnectionStringsCollection(
    connectionsResourcesCollection
  )

  return {
    chatsCollection: createChatsCollection(),
    chatsMessagesCollection: createChatsMessagesCollection(),
    chatsMessagesPartsCollection: createChatsMessagesPartsCollection(),
    connectionMachinesCollection: createConnectionMachinesCollection(),
    connectionStringsCollection,
    connectionsCollection: createConnectionsCollection(
      connectionStringsCollection
    ),
    connectionsResourcesCollection,
    machinesCollection: createMachinesCollection(),
    queriesCollection: createQueriesCollection(),
    schemaNotesCollection: createSchemaNotesCollection(),
    workspacesCollection: createWorkspacesCollection(),
  }
}

type Collections = ReturnType<typeof createCollections>

let current: { collections: Collections; offline: OfflineExecutor } | null =
  null

const init = () => {
  if (current) {
    return current
  }

  const collections = createCollections()

  current = {
    collections,
    offline: startOfflineExecutor({
      collections,
      mutationFns: {
        push: ({ transaction }) =>
          runtime.runPromise(
            // WARN(race): One at a time: a connection must land before the resource referencing it.
            Effect.forEach(
              transaction.mutations,
              (mutation) => {
                const push:
                  | ((
                      pending: typeof mutation
                    ) => Effect.Effect<void, unknown, AppServices>)
                  | undefined = mutation.collection.utils.push
                if (!push) {
                  return Effect.fail(
                    new NonRetriableError(
                      `${mutation.collection.id} cannot be written offline`
                    )
                  )
                }
                return push(mutation).pipe(
                  Effect.mapError((failure) =>
                    Predicate.isError(failure) &&
                    Predicate.hasProperty(failure, '_tag') &&
                    !isServerError(failure)
                      ? new NonRetriableError(failure.message)
                      : failure
                  )
                )
              },
              { discard: true }
            )
          ),
      },
    }),
  }

  return current
}

export const getCollections = (): Collections => init().collections

export const whenOfflineReady = () => init().offline.waitForInit()

let directPushes = Promise.resolve()

export const mutateOffline = (mutate: () => void) => {
  const { offline } = init()
  const tx = offline.createOfflineTransaction({
    autoCommit: false,
    mutationFnName: 'push',
  })
  const transaction = tx.mutate(mutate)
  if (offline.isOfflineEnabled) {
    silently(() => tx.commit())
  } else {
    // WARN(race): Outside the outbox leader tab a commit pushes at once, so they chain: a connection lands before rows referencing it.
    directPushes = directPushes.then(() => silently(() => tx.commit()))
  }
  silently(() => transaction.when('settled'))
  return transaction
}

export const cleanCollections = async () => {
  if (!current) {
    return
  }

  const { collections, offline } = current
  current = null
  await offline.clearOutbox()
  offline.dispose()
  // WARN(engine): Not collection.cleanup(): it wipes rows under still-mounted live queries.
  for (const collection of Object.values(collections)) {
    if ('abortSync' in collection.utils) {
      collection.utils.abortSync()
    }
  }
}

const { useRouteContext } = getRouteApi('/_protected')

export const useCollections = (): Collections => useRouteContext().collections
