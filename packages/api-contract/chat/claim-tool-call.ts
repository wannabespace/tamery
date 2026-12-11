import { makeRpc } from '@tamery/shared/rpc'
import { Uuid7 } from '@tamery/shared/schemas'
import { Schema } from 'effect'

import { AiPermissions } from '../middleware'
import { ToolCallId } from './schemas'

export const ClaimToolCall = makeRpc('ClaimToolCall', {
  payload: {
    byUser: Schema.Boolean,
    chatId: Uuid7,
    /** WARN(contract): Only a build that runs commands sends it; an older window must never take a command it would refuse. */
    commands: Schema.optional(Schema.Boolean),
    /** WARN(contract): Only a build that runs file tools sends it; a 0.99 window must never take a file call it would refuse. */
    files: Schema.optional(Schema.Boolean),
    toolCallId: ToolCallId.check(Schema.isMinLength(1)),
    toolName: Schema.String.check(Schema.isMinLength(1)),
    windowId: Uuid7,
  },
  success: Schema.Boolean,
}).middleware(AiPermissions)
