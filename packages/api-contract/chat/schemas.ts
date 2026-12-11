import type { AppMessageMetadata, AppMessagePart } from '@tamery/ai/message'
import { agentReport } from '@tamery/shared/ai/agent-report'
import {
  MAX_MCP_SERVERS,
  MCP_SERVER_NAME_CHARS,
  MCP_TOOL_DESCRIPTION_CHARS,
  MCP_TOOL_SCHEMA_CHARS,
  MCP_TOOLS_PER_SERVER,
} from '@tamery/shared/ai/mcp-servers'
import {
  AiBudgetSpent,
  NoAiProvider,
  PaidCallsBusy,
} from '@tamery/shared/errors/billing'
import {
  AgentLimitReached,
  ChatNotFound,
  ModelUnavailable,
  PinnedProviderUnavailable,
} from '@tamery/shared/errors/chat'
import { ConnectionResourceNotFound } from '@tamery/shared/errors/connections'
import { jsonEncoded, Output } from '@tamery/shared/rpc'
import { limited, Uuid7 } from '@tamery/shared/schemas'
import type { UIMessageChunk } from 'ai'
import { Schema } from 'effect'

import { RowFields } from '../schemas'

export const NoChat = [ChatNotFound, ConnectionResourceNotFound]

export const LocalTools = Schema.optional(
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
          inputSchema: jsonEncoded(
            Schema.Record(Schema.String, Schema.Unknown).check(
              Schema.makeFilter(
                (schema) =>
                  JSON.stringify(schema).length <= MCP_TOOL_SCHEMA_CHARS
              )
            )
          ),
          name: Schema.String.check(
            Schema.isMinLength(1),
            Schema.isMaxLength(200)
          ),
          title: Schema.NullOr(limited(200)),
        })
      ).check(Schema.isMaxLength(MCP_TOOLS_PER_SERVER)),
    })
  ).check(Schema.isMaxLength(MAX_MCP_SERVERS))
)

// WARN(race): A turn resumed after a pause names what the chat held then, so the server refuses it once the chat went on elsewhere.
export const ResumeOf = Schema.optional(
  Schema.Struct({
    answerIds: Schema.Array(limited(200)).check(Schema.isMaxLength(10)),
    askedId: limited(200),
  })
)

export const UnpaidError = [
  AiBudgetSpent,
  NoAiProvider,
  PinnedProviderUnavailable,
]

export const StartTurnError = [
  ...NoChat,
  ...UnpaidError,
  AgentLimitReached,
  ModelUnavailable,
  PaidCallsBusy,
]

export const ToolCallId = limited(200)

export const AgentHostCommand = Schema.Union([
  Schema.Struct({
    agentId: Uuid7,
    chatId: Uuid7,
    fresh: Schema.Boolean,
    history: Schema.NullOr(Schema.String),
    kind: Schema.Literal('turn'),
    text: Schema.String,
    turnId: Uuid7,
  }),
  Schema.Struct({ kind: Schema.Literal('stop'), turnId: Uuid7 }),
  Schema.Struct({
    approved: Schema.Boolean,
    id: Uuid7,
    kind: Schema.Literal('answer'),
  }),
])

export const AgentAnswer = Schema.Union([
  Schema.Struct({ kind: Schema.Literal('answered'), report: agentReport }),
  Schema.Struct({
    kind: Schema.Literal('failed'),
    message: limited(1000),
    status: Schema.Literals(['invalid', 'unavailable']),
  }),
  Schema.Struct({
    kind: Schema.Literal('limited'),
    resetsAt: Schema.NullOr(Schema.Finite),
  }),
])

const ChunkId = limited(200)

// WARN(security): Only the parts an agent answer holds; the server adds `dynamic`, so no chunk names a Tamery tool the window would run.
export const AgentChunk = Schema.Union([
  Schema.Struct({
    id: ChunkId,
    type: Schema.Literals([
      'reasoning-end',
      'reasoning-start',
      'text-end',
      'text-start',
    ]),
  }),
  Schema.Struct({
    delta: Schema.String,
    id: ChunkId,
    type: Schema.Literals(['reasoning-delta', 'text-delta']),
  }),
  Schema.Struct({
    input: Schema.Unknown,
    toolCallId: ToolCallId,
    toolName: limited(200),
    type: Schema.Literal('tool-input-available'),
  }),
  Schema.Struct({
    output: Schema.Unknown,
    toolCallId: ToolCallId,
    type: Schema.Literal('tool-output-available'),
  }),
  Schema.Struct({
    errorText: Schema.String,
    toolCallId: ToolCallId,
    type: Schema.Literal('tool-output-error'),
  }),
  Schema.Struct({
    toolCallId: ToolCallId,
    type: Schema.Literal('tool-output-denied'),
  }),
  Schema.Struct({
    approvalId: ChunkId,
    toolCallId: ToolCallId,
    type: Schema.Literal('tool-approval-request'),
  }),
  Schema.Struct({
    approvalId: ChunkId,
    approved: Schema.Boolean,
    type: Schema.Literal('tool-approval-response'),
  }),
])

export const AgentTurnPush = Schema.Struct({
  answer: Schema.NullOr(AgentAnswer),
  chunks: Schema.Array(AgentChunk).check(Schema.isMaxLength(256)),
  seq: Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)),
})

export const ChatRow = Schema.Struct({
  ...RowFields,
  compactPercent: Schema.NullOr(Schema.Number),
  compaction: Schema.NullOr(
    Schema.Struct({ summary: Schema.String, throughMessageId: Schema.String })
  ),
  connectionResourceId: Schema.String,
  lastMessageAt: Schema.NullOr(Schema.Date),
  parentChatId: Schema.NullOr(Schema.String),
  pinnedAt: Schema.NullOr(Schema.Date),
  status: Schema.NullOr(Schema.Literal('waiting')),
  title: Schema.NullOr(Schema.String),
})

// WARN(contract): Metadata, parts and chunks are typed, never checked: the AI SDK leaves `undefined` keys, which the JSON codec refuses.
export const ChatChunk = Output<UIMessageChunk>()

export const ChatMessageRow = Schema.Struct({
  ...RowFields,
  chatId: Schema.String,
  metadata: Schema.NullOr(Output<AppMessageMetadata>()),
  role: Schema.Literals(['assistant', 'system', 'user']),
})

export const ChatMessagePartRow = Schema.Struct({
  ...RowFields,
  messageId: Schema.String,
  order: Schema.Number,
  part: Output<AppMessagePart>(),
})
