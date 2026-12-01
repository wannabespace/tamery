import { Layer } from 'effect'

import { EncryptionKeys } from './encryption-keys'
import { Workspaces } from './workspaces'

export { EncryptionKeys } from './encryption-keys'
export { inEditableWorkspace, inMemberWorkspace } from './scope'
export { Workspaces } from './workspaces'

export const workspacesLayer = Workspaces.layer.pipe(
  Layer.provideMerge(EncryptionKeys.layer)
)
