import type { WorkspaceRole } from '@tamery/shared/workspace'
import { persistedCollectionOptions } from '@tanstack/browser-db-sqlite-persistence'
import { createCollection } from '@tanstack/react-db'
import { Effect, Stream } from 'effect'

import { ApiClient } from '~/core/api/api'
import { queryClient } from '~/core/api/query-client'
import { rpc } from '~/core/api/rpc'
import { persistence } from '~/core/storage/database'
import type { BaseTable } from '~/core/storage/sync'
import {
  PERSISTED_SCHEMA_VERSION,
  syncCollectionOptions,
} from '~/core/storage/sync'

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
        events: Stream.unwrap(
          ApiClient.pipe(
            Effect.map((api) =>
              Stream.merge(
                api.WorkspaceEvents().pipe(
                  Stream.tap((message) =>
                    Effect.sync(() => {
                      if (message.type !== 'delete') {
                        void queryClient.invalidateQueries({
                          queryKey: rpc.ListWorkspaceMembers.key({
                            input: { workspaceId: message.value.id },
                          }),
                        })
                      }
                    })
                  )
                ),
                api.WorkspaceInvitationEvents().pipe(
                  Stream.tap(() =>
                    Effect.sync(() => {
                      void queryClient.invalidateQueries({
                        queryKey: rpc.ListWorkspaceInvitations.key(),
                      })
                    })
                  ),
                  Stream.drain
                )
              )
            )
          )
        ),
        getKey: (item) => item.id,
        id: 'workspaces',
        sync: (rows) =>
          Effect.andThen(ApiClient, (api) => api.SyncWorkspaces(rows)),
      }),
      persistence,
      schemaVersion: PERSISTED_SCHEMA_VERSION,
    })
  )
