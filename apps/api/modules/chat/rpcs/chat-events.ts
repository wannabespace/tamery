import { KeepAlive } from '@tamery/shared/rpc'
import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { Auth } from '../../../rpc/middleware'
import { SyncChange } from '../../../rpc/schemas'
import { ChatRow } from './schemas'

export const ChatEvents = Rpc.make('ChatEvents', {
  stream: true,
  success: Schema.Union([SyncChange(ChatRow), KeepAlive]),
}).middleware(Auth)
