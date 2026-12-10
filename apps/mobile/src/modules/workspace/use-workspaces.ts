import { resolveActiveWorkspace } from '@tamery/shared/workspace'
import { useLiveQuery } from '@tanstack/react-db'
import { useSubscription } from 'seitu/react'

import { posthog } from '~/core/analytics/posthog'
import { getCollections } from '~/core/collections'
import { activeWorkspaceId } from '~/core/storage/preferences'

export const useWorkspaces = () => {
  const { workspacesCollection } = getCollections()
  const { data: workspaces, isLoading } = useLiveQuery({
    query: (q) =>
      q.from({ w: workspacesCollection }).orderBy(({ w }) => w.name),
  })
  const activeId = useSubscription(activeWorkspaceId)
  const active = resolveActiveWorkspace(workspaces, activeId)

  return {
    active,
    isLoading,
    select: (workspaceId: string) => {
      if (workspaceId === active?.id) {
        return
      }
      activeWorkspaceId.set(workspaceId)
      void posthog.capture('workspace_switched')
    },
    workspaces,
  }
}
