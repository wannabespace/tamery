import { expireSession } from './auth/session'
import { createConnectionStringsCollection } from './connection/connection-strings'
import { createConnectionsCollection } from './connection/sync'
import { createWorkspacesCollection } from './workspace/sync'

const createCollections = () => {
  const connectionStringsCollection = createConnectionStringsCollection()

  return {
    connectionStringsCollection,
    connectionsCollection: createConnectionsCollection(
      connectionStringsCollection,
      () => expireSession()
    ),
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
