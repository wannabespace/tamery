import { RpcGroup } from 'effect/rpc'

import { RequestLog } from '../../../rpc/middleware'
import { GetUserCount } from './get-user-count'
import { HasPasskey } from './has-passkey'
import { ListSessions } from './list-sessions'
import { RevokeSession } from './revoke-session'

export const AccountRpcs = RpcGroup.make(
  RevokeSession,
  ListSessions,
  HasPasskey,
  GetUserCount
).middleware(RequestLog)
