import { makeRpc } from '@tamery/shared/rpc'
import { Uuid7 } from '@tamery/shared/schemas'
import { Schema } from 'effect'

import { AiPermissions } from '../middleware'
import { ToolCallId } from './schemas'

export const ClaimToolCall = makeRpc('ClaimToolCall', {
  payload: {
    byUser: Schema.Boolean,
    chatId: Uuid7,
    toolCallId: ToolCallId.check(Schema.isMinLength(1)),
    toolName: Schema.String.check(Schema.isMinLength(1)),
    windowId: Uuid7,
  },
  success: Schema.Boolean,
}).middleware(AiPermissions)
