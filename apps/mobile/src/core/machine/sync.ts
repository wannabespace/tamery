import type {
  ConnectionMachine as ConnectionMachineRow,
  Machine as MachineRow,
} from '@tamery/api-contract/machines/schemas'
import { persistedCollectionOptions } from '@tanstack/expo-db-sqlite-persistence'
import { createCollection } from '@tanstack/react-db'
import { Effect, Stream } from 'effect'

import { ApiClient } from '../api/api'
import { persistence } from '../storage/database'
import { runsOnSynced } from '../storage/preferences'
import type { SyncedRow } from '../storage/sync'
import {
  PERSISTED_SCHEMA_VERSION,
  syncCollectionOptions,
} from '../storage/sync'

export type Machine = SyncedRow<typeof MachineRow>

/** WARN(contract): Once `runs-on.ts` knows the routes, no row or Tamery Cloud's id means the phone's own route; the desktop's This computer writes no row. */
export type ConnectionMachine = SyncedRow<typeof ConnectionMachineRow>

export const createMachinesCollection = (onUnauthorized: () => void) =>
  createCollection(
    persistedCollectionOptions({
      ...syncCollectionOptions<Machine>({
        events: Stream.unwrap(
          ApiClient.pipe(Effect.map((api) => api.MachineEvents()))
        ),
        getKey: (item) => item.id,
        id: 'machines',
        onUnauthorized,
        sync: (rows) =>
          Effect.andThen(ApiClient, (api) => api.SyncMachines(rows)),
      }),
      persistence,
      schemaVersion: PERSISTED_SCHEMA_VERSION,
    })
  )

export const createConnectionMachinesCollection = (
  onUnauthorized: () => void
) =>
  createCollection(
    persistedCollectionOptions({
      ...syncCollectionOptions<ConnectionMachine>({
        events: Stream.unwrap(
          ApiClient.pipe(Effect.map((api) => api.ConnectionMachineEvents()))
        ),
        getKey: (item) => item.id,
        id: 'connection-machines',
        onCaughtUp: () => runsOnSynced.set(true),
        onUnauthorized,
        sync: (rows) =>
          Effect.andThen(ApiClient, (api) => api.SyncConnectionMachines(rows)),
      }),
      persistence,
      schemaVersion: PERSISTED_SCHEMA_VERSION,
    })
  )
