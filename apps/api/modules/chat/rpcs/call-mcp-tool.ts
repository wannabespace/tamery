import { Conflict, NotFound } from '@tamery/shared/errors/http'
import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { AiPermissions, RequiredPermission } from '../../../rpc/middleware'
import { Uuid7 } from './remove-chat'

export const ToolCallId = Schema.String.check(Schema.isMaxLength(200))

export const CallMcpTool = Rpc.make('CallMcpTool', {
  error: Schema.Union([Conflict, NotFound]),
  payload: { chatId: Uuid7, toolCallId: ToolCallId },
  success: Schema.Struct({ isError: Schema.Boolean, text: Schema.String }),
})
  .middleware(AiPermissions)
  .annotate(RequiredPermission, 'ai.chat.use')
