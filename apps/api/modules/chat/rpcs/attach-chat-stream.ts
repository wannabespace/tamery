import { chatEffort } from '@tamery/ai/models/settings'
import {
  AiBudgetSpent,
  NoAiProvider,
  PaidCallsBusy,
} from '@tamery/shared/errors/billing'
import {
  ModelUnavailable,
  PinnedProviderUnavailable,
} from '@tamery/shared/errors/chat'
import {
  MAX_MCP_SERVERS,
  MCP_SERVER_NAME_CHARS,
  MCP_TOOL_DESCRIPTION_CHARS,
  MCP_TOOL_SCHEMA_CHARS,
  MCP_TOOLS_PER_SERVER,
} from '@tamery/shared/mcp-servers'
import { Output } from '@tamery/shared/rpc'
import type { UIMessageChunk } from 'ai'
import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { AiPermissions, RequiredPermission } from '../../../rpc/middleware'
import { Uuid7 } from './remove-chat'
import { NoChat } from './save-agent-turn'

/** WARN(security): A desktop window lists the tools of servers on its own computer; they only describe tools to the model, which the window runs after Run. */
export const LocalTools = Schema.optionalKey(
  Schema.Array(
    Schema.Struct({
      name: Schema.String.check(
        Schema.isMinLength(1),
        Schema.isMaxLength(MCP_SERVER_NAME_CHARS)
      ),
      serverId: Uuid7,
      tools: Schema.Array(
        Schema.Struct({
          description: Schema.String.check(
            Schema.isMaxLength(MCP_TOOL_DESCRIPTION_CHARS)
          ),
          inputSchema: Schema.Record(Schema.String, Schema.Unknown).check(
            Schema.makeFilter(
              (schema) => JSON.stringify(schema).length <= MCP_TOOL_SCHEMA_CHARS
            )
          ),
          name: Schema.String.check(
            Schema.isMinLength(1),
            Schema.isMaxLength(200)
          ),
          title: Schema.NullOr(Schema.String.check(Schema.isMaxLength(200))),
        })
      ).check(Schema.isMaxLength(MCP_TOOLS_PER_SERVER)),
    })
  ).check(Schema.isMaxLength(MAX_MCP_SERVERS))
)

export const ChatChunk = Output<UIMessageChunk>()

export const StartTurnError = [
  ...NoChat,
  AiBudgetSpent,
  ModelUnavailable,
  NoAiProvider,
  PaidCallsBusy,
  PinnedProviderUnavailable,
]

export const AttachChatStream = Rpc.make('AttachChatStream', {
  error: Schema.Union(StartTurnError),
  payload: {
    chatId: Uuid7,
    effort: Schema.optionalKey(chatEffort),
    fast: Schema.optionalKey(Schema.Boolean),
    localTools: LocalTools,
    model: Schema.optionalKey(Schema.String),
    providerId: Schema.optionalKey(Uuid7),
  },
  stream: true,
  success: ChatChunk,
})
  .middleware(AiPermissions)
  .annotate(RequiredPermission, 'ai.chat.use')
