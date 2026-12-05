import { Conflict, NotFound } from '@tamery/shared/errors/http'
import { RpcDefect } from '@tamery/shared/rpc'
import { Uuid7 } from '@tamery/shared/schemas'
import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { AiPermissions, RequiredPermission } from '../../../rpc/middleware'
import { ToolCallId } from './schemas'

export const CallMcpTool = Rpc.make('CallMcpTool', {
  defect: RpcDefect,
  error: Schema.Union([Conflict, NotFound]),
  payload: { chatId: Uuid7, toolCallId: ToolCallId },
  success: Schema.Struct({ isError: Schema.Boolean, text: Schema.String }),
})
  .middleware(AiPermissions)
  .annotate(RequiredPermission, 'ai.chat.use')
