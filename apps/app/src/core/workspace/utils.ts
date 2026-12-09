import { EDITOR_ROLES, resolveActiveWorkspace } from '@tamery/shared/workspace'
import { createWebStorageValue } from 'seitu/web'
import { z } from 'zod'

import type { Workspace } from './sync'

export const VIEW_ONLY_MESSAGE =
  'You can only view this workspace. Switch to one you can edit to add a connection.'

export const isViewOnly = (workspace: Workspace | null) =>
  !!workspace && !EDITOR_ROLES.includes(workspace.role)

export const workspaceSelection = {
  current: (workspaces: Workspace[]) =>
    workspaceSelection.resolve(workspaces, workspaceSelection.id.get()),
  id: createWebStorageValue({
    defaultValue: null,
    key: 'tamery.active-workspace-id',
    schema: z.string().nullable(),
    type: 'localStorage',
  }),
  resolve: resolveActiveWorkspace,
  target: (workspaces: Workspace[]) => {
    const current = workspaceSelection.current(workspaces)

    return isViewOnly(current)
      ? workspaceSelection.resolve(workspaces, null)
      : current
  },
  set: (workspaceId: string) => {
    workspaceSelection.id.set(workspaceId)
  },
}
