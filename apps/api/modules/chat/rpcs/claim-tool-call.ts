import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { AiPermissions } from '../../../rpc/middleware'
import { ToolCallId } from './call-mcp-tool'
import { Uuid7 } from './remove-chat'

export const ClaimToolCall = Rpc.make('ClaimToolCall', {
  payload: {
    byUser: Schema.Boolean,
    chatId: Uuid7,
    toolCallId: ToolCallId.check(Schema.isMinLength(1)),
    toolName: Schema.String.check(Schema.isMinLength(1)),
    windowId: Uuid7,
  },
  success: Schema.Boolean,
}).middleware(AiPermissions)
