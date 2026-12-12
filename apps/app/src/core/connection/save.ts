import type { ConnectionString } from '@tamery/connection/local-strings'
import { connectionSecrets } from '@tamery/connection/secrets'
import type {
  ConnectionType,
  Provider,
} from '@tamery/shared/enums/connection-type'
import type { SyncType } from '@tamery/shared/enums/sync-type'
import { toError } from '@tamery/shared/utils'
import { Effect, Exit, Fiber, Redacted } from 'effect'
import { SecureRandom } from 'effect/crypto'
import { toast } from 'sonner'

import { posthog } from '~/core/analytics/posthog'
import { getCollections, mutateOffline } from '~/core/collections'
import type { ConnectionStringInput } from '~/core/connection/connection-strings'
import { findResource } from '~/core/connection/resources'
import { rememberOpenedResource } from '~/core/connection/stores'
import type { Connection } from '~/core/connection/sync'
import { machine } from '~/core/runtime/machine/machine'
import type { RunsOn } from '~/core/runtime/machine/pairing'
import { THIS_COMPUTER, writeRunsOn } from '~/core/runtime/machine/pairing'

export interface ConnectionDetails {
  color?: string | null
  connectionString: string
  foundConnectionString?: string
  label?: string | null
  runsOn: RunsOn
  name: string
  provider: Provider | null
  type: ConnectionType
}

const rollback = (
  failed: ConnectionString,
  stored: ConnectionString | null
) => {
  const { connectionStringsCollection } = getCollections()
  if (
    connectionStringsCollection.get(failed.connectionId)?.encrypted !==
    failed.encrypted
  ) {
    return
  }
  if (stored) {
    connectionStringsCollection.update(failed.connectionId, (draft) => {
      Object.assign(draft, stored)
    })
  } else {
    connectionStringsCollection.delete(failed.connectionId)
  }
  connectionStringsCollection.utils.dropQueries(failed.connectionId)
}

export const saveConnectionString = Effect.fn(function* saveConnectionString({
  connectionString,
  connectionId,
  foundConnectionString,
  runsOn,
  updatedAt,
  writeRow,
}: ConnectionStringInput & {
  foundConnectionString?: string
  runsOn: RunsOn
  writeRow?: (isPasswordExists: boolean) => void
}) {
  const {
    connectionsCollection,
    connectionsResourcesCollection,
    connectionStringsCollection,
  } = getCollections()
  const { record, write } =
    yield* connectionStringsCollection.utils.prepareWrite({
      connectionId,
      connectionString: Redacted.make(connectionString),
      updatedAt,
    })
  const stored = connectionStringsCollection.get(connectionId) ?? null
  const resource = record.defaultResourceName || null
  const existingResource = findResource(connectionId, resource)
  const resourceId = existingResource?.id ?? SecureRandom.uuidV7Unsafe()

  // WARN(race): Before mutateOffline: outside the outbox leader tab, commit pushes synchronously and push reads the string.
  write()
  const tx = mutateOffline(() => {
    if (writeRow) {
      // WARN(contract): An empty password on a device that never had it means unknown, not none: clearing the flag stops every device asking for it.
      writeRow(
        record.isPasswordPopulated ||
          !!foundConnectionString ||
          (!stored?.isPasswordPopulated &&
            !!connectionsCollection.get(connectionId)?.isPasswordExists)
      )
    }
    if (!existingResource) {
      const now = new Date()
      connectionsResourcesCollection.insert({
        connectionId,
        createdAt: now,
        id: resourceId,
        name: resource,
        updatedAt: now,
      })
    }
  })
  writeRunsOn(connectionId, runsOn)

  const settle = Effect.gen(function* settle() {
    const persisted = yield* Effect.exit(
      Effect.tryPromise({
        catch: (error) => error,
        try: () => tx.when('settled'),
      })
    )
    if (Exit.isFailure(persisted)) {
      rollback(record, stored)
      return persisted
    }
    // WARN(race): After the server holds the row (the machine checks it) and before the connection opens (it needs what the machine keeps).
    yield* (
      foundConnectionString
        ? machine.keepFoundPassword({
            connectionId,
            connectionString,
            found: foundConnectionString,
          })
        : machine.saveSecrets(connectionId)
    ).pipe(
      Effect.catch((error) =>
        Effect.sync(() => {
          toast.error(toError(error).message, {
            id: `machine-save-${connectionId}`,
          })
        })
      )
    )
    if (resource && resource !== stored?.defaultResourceName) {
      rememberOpenedResource(connectionId, resource)
    }
    return persisted
  })

  return { resource, resourceId, settled: yield* Effect.forkDetach(settle) }
})

export const clearConnectionPassword = Effect.fn(
  function* clearConnectionPassword(connectionId: string) {
    const { connectionStringsCollection } = getCollections()
    const record = connectionStringsCollection.get(connectionId)
    if (!record) {
      return
    }

    const saved = Redacted.value(
      yield* connectionStringsCollection.utils.decrypt(connectionId)
    )
    if (!connectionSecrets.stored(saved)) {
      toast.info('No credentials are saved on this device')
      return
    }

    const { write } = yield* connectionStringsCollection.utils.prepareWrite({
      connectionId,
      connectionString: Redacted.make(connectionSecrets.strip(saved)),
      updatedAt: record.updatedAt,
    })
    write()

    posthog.capture('connection_password_cleared')
    toast.success('Credentials cleared from this device')
  }
)

const saveConnection = Effect.fn(function* saveConnection(
  connectionId: string,
  {
    connectionString,
    foundConnectionString,
    runsOn,
    ...details
  }: ConnectionDetails,
  writeRow: (
    row: Omit<
      Connection,
      'createdAt' | 'id' | 'syncType' | 'workspaceId' | 'workspaceMachineId'
    >
  ) => void
) {
  const updatedAt = new Date()
  const saved = yield* saveConnectionString({
    connectionId,
    connectionString: connectionString.trim(),
    foundConnectionString,
    runsOn,
    updatedAt,
    writeRow: (isPasswordExists) =>
      writeRow({
        color: details.color || null,
        isPasswordExists,
        label: details.label || null,
        name: details.name,
        provider: details.provider,
        type: details.type,
        updatedAt,
      }),
  })
  // WARN(race): The cloud proxy and a machine read the server's row, so it must hold it before the connection opens.
  if ((!window.electron || runsOn !== THIS_COMPUTER) && navigator.onLine) {
    const persisted = yield* Fiber.join(saved.settled)
    yield* persisted
  }
  return saved
})

export const createConnection = Effect.fn(function* createConnection({
  syncType,
  workspaceId,
  ...details
}: ConnectionDetails & { syncType: SyncType; workspaceId: string }) {
  const id = SecureRandom.uuidV7Unsafe()
  const { resourceId } = yield* saveConnection(id, details, (row) => {
    getCollections().connectionsCollection.insert({
      ...row,
      createdAt: row.updatedAt,
      id,
      syncType,
      workspaceId,
      workspaceMachineId: null,
    })
  })
  return { id, resourceId }
})

export const updateConnection = (
  connectionId: string,
  details: ConnectionDetails
) =>
  saveConnection(connectionId, details, (row) => {
    getCollections().connectionsCollection.update(connectionId, (draft) => {
      Object.assign(draft, row)
    })
  })
