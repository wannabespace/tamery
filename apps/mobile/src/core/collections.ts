import { expireSession } from './auth/session'
import {
  createChatsCollection,
  createChatsMessagesCollection,
  createChatsMessagesPartsCollection,
} from './chat/sync'
import { createConnectionStringsCollection } from './connection/connection-strings'
import {
  createConnectionsCollection,
  createConnectionsResourcesCollection,
} from './connection/sync'
import {
  createConnectionMachinesCollection,
  createMachinesCollection,
} from './machine/sync'
import { createSavedQueriesCollection } from './saved/sync'
import { createWorkspacesCollection } from './workspace/sync'

const createCollections = () => {
  const connectionStringsCollection = createConnectionStringsCollection()

  return {
    chatsCollection: createChatsCollection(() => expireSession()),
    chatsMessagesCollection: createChatsMessagesCollection(() =>
      expireSession()
    ),
    chatsMessagesPartsCollection: createChatsMessagesPartsCollection(() =>
      expireSession()
    ),
    connectionMachinesCollection: createConnectionMachinesCollection(() =>
      expireSession()
    ),
    connectionStringsCollection,
    connectionsCollection: createConnectionsCollection(
      connectionStringsCollection,
      () => expireSession()
    ),
    connectionsResourcesCollection: createConnectionsResourcesCollection(() =>
      expireSession()
    ),
    machinesCollection: createMachinesCollection(() => expireSession()),
    savedQueriesCollection: createSavedQueriesCollection(() => expireSession()),
    workspacesCollection: createWorkspacesCollection(() => expireSession()),
  }
}

type Collections = ReturnType<typeof createCollections>

let current: Collections | null = null

export const getCollections = (): Collections => {
  current ??= createCollections()
  return current
}

// WARN(engine): Not cleanup() (wipes rows under live queries), and `current` stays: a same-ID Collection under a mounted hook throws.
export const cleanCollections = () => {
  for (const collection of Object.values(current ?? {})) {
    if ('abortSync' in collection.utils) {
      collection.utils.abortSync()
    }
  }
}

export const resetCollections = () => {
  current = null
}
