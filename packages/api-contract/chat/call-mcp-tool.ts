import { Conflict, NotFound } from '@tamery/shared/errors/http'
import { makeRpc } from '@tamery/shared/rpc'
import { Uuid7 } from '@tamery/shared/schemas'
import { Schema } from 'effect'

import { AiPermissions, RequiredPermission } from '../middleware'
import { ToolCallId } from './schemas'

export const CallMcpTool = makeRpc('CallMcpTool', {
  error: Schema.Union([Conflict, NotFound]),
  payload: { chatId: Uuid7, toolCallId: ToolCallId },
  success: Schema.Struct({ isError: Schema.Boolean, text: Schema.String }),
})
  .middleware(AiPermissions)
  .annotate(RequiredPermission, 'ai.chat.use')
