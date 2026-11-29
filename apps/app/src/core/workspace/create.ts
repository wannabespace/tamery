import { Effect } from 'effect'

import { getCollections } from '~/core/collections'
import { api } from '~/lib/api'

import { workspaceSelection } from './utils'

export const createWorkspace = Effect.fn(function* createWorkspace(
  name: string
) {
  const { workspacesCollection } = getCollections()

  const workspace = yield* api.workspaces.create({ name })

  yield* workspacesCollection.utils.awaitChange(
    workspace.id,
    workspace.updatedAt
  )

  workspaceSelection.set(workspace.id)

  return workspace
})
