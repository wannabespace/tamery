import { toast } from 'sonner'

import { getCollections } from '~/core/collections'

import { isViewOnly, VIEW_ONLY_MESSAGE, workspaceSelection } from './utils'

export const checkWorkspaceEditable = () => {
  if (
    isViewOnly(
      workspaceSelection.current(getCollections().workspacesCollection.toArray)
    )
  ) {
    toast.error(VIEW_ONLY_MESSAGE)
    return false
  }

  return true
}
