import { revokeSession } from './routers/account/revoke-session'
import { sessions } from './routers/account/sessions'
import { hasPasskey } from './routers/has-passkey'
import { userCount } from './routers/user-count'
import { AccountRpcs } from './rpcs'

export const accountHandlers = AccountRpcs.toLayer({
  'account.revokeSession': revokeSession,
  'account.sessions': sessions,
  hasPasskey,
  userCount,
})
