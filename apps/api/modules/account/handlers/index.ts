import { Layer } from 'effect'

import { getUserCountHandler } from './get-user-count'
import { hasPasskeyHandler } from './has-passkey'
import { listSessionsHandler } from './list-sessions'
import { revokeSessionHandler } from './revoke-session'

export const accountHandlers = Layer.mergeAll(
  getUserCountHandler,
  hasPasskeyHandler,
  listSessionsHandler,
  revokeSessionHandler
)
