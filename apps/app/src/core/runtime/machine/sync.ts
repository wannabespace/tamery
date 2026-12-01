import type { MachineId, TAMERY_CLOUD } from '@tamery/shared/machine'
import { persistedCollectionOptions } from '@tanstack/browser-db-sqlite-persistence'
import { createCollection } from '@tanstack/react-db'

import { api, eventStream } from '~/lib/api'
import { persistence } from '~/lib/database'
import type { BaseTable } from '~/lib/sync'
import { PERSISTED_SCHEMA_VERSION, syncCollectionOptions } from '~/lib/sync'

export interface Machine extends BaseTable {
  name: string
  seenAt: Date
  urls: string[]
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
        events: eventStream(api.machines.events()),
        getKey: (item) => item.id,
        id: 'machines',
        mutations: {
          delete: (id) => api.machines.remove({ id }),
        },
        sync: (rows) => api.machines.sync(rows),
      }),
      persistence,
      schemaVersion: PERSISTED_SCHEMA_VERSION,
    })
  )

export const createConnectionMachinesCollection = () =>
  createCollection(
    persistedCollectionOptions({
      ...syncCollectionOptions<ConnectionMachine>({
        events: eventStream(api.connectionMachines.events()),
        getKey: (item) => item.id,
        id: 'connection-machines',
        mutations: {
          delete: (id) => api.connectionMachines.remove({ id }),
          insert: (value) => api.connectionMachines.create(value),
          update: (id, _changes, { machineId }) =>
            api.connectionMachines.update({ id, machineId }),
        },
        sync: (rows) => api.connectionMachines.sync(rows),
      }),
      persistence,
      schemaVersion: PERSISTED_SCHEMA_VERSION,
    })
  )
