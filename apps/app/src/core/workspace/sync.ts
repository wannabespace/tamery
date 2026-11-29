import type { WorkspaceRole } from '@tamery/shared/workspace'
import { persistedCollectionOptions } from '@tanstack/browser-db-sqlite-persistence'
import { createCollection } from '@tanstack/react-db'

import { api, eventStream } from '~/lib/api'
import { persistence } from '~/lib/database'
import type { BaseTable } from '~/lib/sync'
import { PERSISTED_SCHEMA_VERSION, syncCollectionOptions } from '~/lib/sync'

export interface Workspace extends BaseTable {
  name: string
  slug: string
  logo: string | null
  metadata: string | null
  role: WorkspaceRole
}

export const createWorkspacesCollection = () =>
  createCollection(
    persistedCollectionOptions({
      ...syncCollectionOptions<Workspace>({
        events: eventStream(api.workspaces.events()),
        getKey: (item) => item.id,
        id: 'workspaces',
        sync: (rows) => api.workspaces.sync(rows),
      }),
      persistence,
      schemaVersion: PERSISTED_SCHEMA_VERSION,
    })
  )
