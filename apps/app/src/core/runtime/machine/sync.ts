import type { MachineId, TAMERY_CLOUD } from '@tamery/shared/machine'
import { persistedCollectionOptions } from '@tanstack/browser-db-sqlite-persistence'
import { createCollection } from '@tanstack/react-db'
import { Effect, Stream } from 'effect'

import { ApiClient } from '~/core/api/api'
import { persistence } from '~/core/storage/database'
import type { BaseTable } from '~/core/storage/sync'
import {
  PERSISTED_SCHEMA_VERSION,
  syncCollectionOptions,
} from '~/core/storage/sync'

export interface Machine extends BaseTable {
  name: string
  seenAt: Date
  urls: readonly string[]
}

/** WARN(contract): No row means here: the cloud proxy on the web, this computer on desktop. Read it as `RunsOn`. */
export interface ConnectionMachine extends BaseTable {
  connectionId: string
  machineId: MachineId | typeof TAMERY_CLOUD
}

export const createMachinesCollection = () =>
  createCollection(
    persistedCollectionOptions({
      ...syncCollectionOptions<Machine>({
        events: Stream.unwrap(
          ApiClient.pipe(Effect.map((api) => api.MachineEvents()))
        ),
        getKey: (item) => item.id,
        id: 'machines',
        mutations: {
          delete: (id) =>
            Effect.andThen(ApiClient, (api) => api.RemoveMachine({ id })),
        },
        sync: (rows) =>
          Effect.andThen(ApiClient, (api) => api.SyncMachines(rows)),
      }),
      persistence,
      schemaVersion: PERSISTED_SCHEMA_VERSION,
    })
  )

export const createConnectionMachinesCollection = () =>
  createCollection(
    persistedCollectionOptions({
      ...syncCollectionOptions<ConnectionMachine>({
        events: Stream.unwrap(
          ApiClient.pipe(Effect.map((api) => api.ConnectionMachineEvents()))
        ),
        getKey: (item) => item.id,
        id: 'connection-machines',
        mutations: {
          delete: (id) =>
            Effect.andThen(ApiClient, (api) =>
              api.RemoveConnectionMachine({ id })
            ),
          insert: (value) =>
            Effect.andThen(ApiClient, (api) =>
              api.CreateConnectionMachine(value)
            ),
          update: (id, _changes, { machineId }) =>
            Effect.andThen(ApiClient, (api) =>
              api.UpdateConnectionMachine({ id, machineId })
            ),
        },
        sync: (rows) =>
          Effect.andThen(ApiClient, (api) => api.SyncConnectionMachines(rows)),
      }),
      persistence,
      schemaVersion: PERSISTED_SCHEMA_VERSION,
    })
  )
