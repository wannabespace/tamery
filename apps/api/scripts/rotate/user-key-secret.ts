import { env } from '@tamery/db/env'
import { workspaceEncryptionKeys } from '@tamery/db/schema'

import type { EncryptedColumn } from './column-key'
import { runColumnKeyRotation } from './column-key'

export const USER_KEY_SECRET_COLUMNS: EncryptedColumn[] = [
  {
    cipher: workspaceEncryptionKeys.secret,
    id: workspaceEncryptionKeys.workspaceId,
  },
]

if (import.meta.main) {
  await runColumnKeyRotation({
    columns: USER_KEY_SECRET_COLUMNS,
    secretName: 'USER_KEY_SECRET',
    secrets: env.USER_KEY_SECRET,
  })
}
