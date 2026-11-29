import { chats, chatsSelectSchema } from '@tamery/db/schema'

import { createSyncOutputSchema } from '~/orpc/lib/sync'
import { createUserScopedSync } from '~/orpc/lib/sync-procedures'

export const sync = createUserScopedSync(
  chats,
  createSyncOutputSchema(chatsSelectSchema).array()
)
