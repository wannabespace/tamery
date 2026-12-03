import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { AiPermissions } from '../../../rpc/middleware'
import { Uuid7 } from '../../../rpc/schemas'

export const IsChatRunning = Rpc.make('IsChatRunning', {
  payload: { chatId: Uuid7 },
  success: Schema.Boolean,
}).middleware(AiPermissions)
