import '@tamery/shared/arktype-config'
import { env } from '@tamery/db/env'
import { workspaceEncryptionKeys } from '@tamery/db/schema'

import { runColumnKeyRotation } from './column-key'

await runColumnKeyRotation({
  columns: [
    {
      cipher: workspaceEncryptionKeys.secret,
      id: workspaceEncryptionKeys.workspaceId,
    },
  ],
  secretName: 'USER_KEY_SECRET',
  secrets: env.USER_KEY_SECRET,
})
