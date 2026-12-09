import { Effect } from 'effect'

import { ApiClient } from '~/core/api/api'
import { getCollections } from '~/core/collections'

import { workspaceSelection } from './utils'

export const createWorkspace = Effect.fn(function* createWorkspace(
  name: string
) {
  const { workspacesCollection } = getCollections()

  const workspace = yield* Effect.andThen(ApiClient, (api) =>
    api.CreateWorkspace({ name })
  )

  yield* workspacesCollection.utils.awaitChange(
    workspace.id,
    workspace.updatedAt
  )

  workspaceSelection.set(workspace.id)

  return workspace
})
