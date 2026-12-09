import type { Workspace as WorkspaceRow } from '@tamery/api-contract/workspaces/schemas'
import { persistedCollectionOptions } from '@tanstack/expo-db-sqlite-persistence'
import { createCollection } from '@tanstack/react-db'
import { Effect, Stream } from 'effect'

import { ApiClient } from '../api/api'
import { persistence } from '../storage/database'
import type { SyncedRow } from '../storage/sync'
import {
  PERSISTED_SCHEMA_VERSION,
  syncCollectionOptions,
} from '../storage/sync'

export type Workspace = SyncedRow<typeof WorkspaceRow>

export const createWorkspacesCollection = (onUnauthorized: () => void) =>
  createCollection(
    persistedCollectionOptions({
      ...syncCollectionOptions<Workspace>({
        events: Stream.unwrap(
          ApiClient.pipe(Effect.map((api) => api.WorkspaceEvents()))
        ),
        getKey: (item) => item.id,
        id: 'workspaces',
        onUnauthorized,
        sync: (rows) =>
          Effect.andThen(ApiClient, (api) => api.SyncWorkspaces(rows)),
      }),
      persistence,
      schemaVersion: PERSISTED_SCHEMA_VERSION,
    })
  )
