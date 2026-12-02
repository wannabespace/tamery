import { chats } from '@tamery/db/schema'

import { createUserScopedSync } from '~/rpc/sync'

import { chatsOutput } from '../../publishers'

export const sync = createUserScopedSync(chats, chatsOutput.array())
