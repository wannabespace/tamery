import { CHAT_LIMITS, DICTATION } from '@tamery/ai/limits'
import type { AppMessageMetadata, AppMessagePart } from '@tamery/ai/message'
import { CHAT_EFFORTS, chatEffort } from '@tamery/ai/models/settings'
import {
  AI_PROVIDER_STATUSES,
  MAX_AI_PROVIDERS,
} from '@tamery/shared/ai-provider'
import {
  AiBudgetSpent,
  NoAiProvider,
  PaidCallsBusy,
} from '@tamery/shared/errors/billing'
import {
  ChatNotFound,
  DictationNotSupported,
  ModelUnavailable,
  PinnedProviderUnavailable,
  WebSearchNotSupported,
} from '@tamery/shared/errors/chat'
import { ConnectionResourceNotFound } from '@tamery/shared/errors/connections'
import {
  BadRequest,
  Conflict,
  InternalError,
  NotFound,
  TooManyRequests,
} from '@tamery/shared/errors/http'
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
import { Rpc, RpcGroup } from 'effect/rpc'

import {
  AiPermissions,
  Auth,
  PaidAi,
  RequestLog,
  RateLimit,
  RequiredPermission,
} from '../../rpc/middleware'
import { SyncChange, SyncPayload } from '../../rpc/schemas'

const Uuid7 = Schema.String.check(Schema.isUUID(7))

export const FailedAgents = Schema.Array(
  Schema.Struct({
    id: Uuid7,
    status: Schema.Literals(AI_PROVIDER_STATUSES),
  })
).check(Schema.isMaxLength(MAX_AI_PROVIDERS))

/** WARN(security): A desktop window lists the tools of servers on its own computer; they only describe tools to the model, which the window runs after Run. */
const LocalTools = Schema.optionalKey(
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

const WAV_HEADER_BYTES = 44
const MAX_AUDIO_BYTES =
  WAV_HEADER_BYTES + DICTATION.sampleRate * 2 * (DICTATION.seconds + 1)

export const ChatPayload = Schema.Struct({ chatId: Uuid7 })

export const ToolCallPayload = Schema.Struct({
  chatId: Uuid7,
  toolCallId: Schema.String.check(Schema.isMaxLength(200)),
})

export const ChatsRemovePayload = Schema.Struct({ id: Uuid7 })

/** WARN(contract): `compactAt` is bounds-checked by the handler: its maximum comes from the model list, which the app does not bundle. */
export const ChatsUpdatePayload = Schema.Struct({
  compactAt: Schema.optionalKey(Schema.NullOr(Schema.Int)),
  id: Schema.String.check(Schema.isUUID()),
  pinnedAt: Schema.optionalKey(Schema.NullOr(Schema.Date)),
  title: Schema.optionalKey(Schema.NullOr(Schema.String)),
})

export const ChatsSaveAgentTurnPayload = Schema.Struct({
  chatId: Uuid7,
  connectionResourceId: Uuid7,
  messages: Schema.Array(Schema.Unknown).check(
    Schema.isMinLength(1),
    Schema.isMaxLength(2)
  ),
  providerId: Uuid7,
})

export const ChatsMessagesUpdatePayload = Schema.Struct({
  id: Uuid7,
  rating: Schema.NullOr(Schema.Literals(['down', 'up'])),
})

export const AiAttachStreamPayload = Schema.Struct({
  chatId: Uuid7,
  effort: Schema.optionalKey(chatEffort),
  fast: Schema.optionalKey(Schema.Boolean),
  localTools: LocalTools,
  model: Schema.optionalKey(Schema.String),
  providerId: Schema.optionalKey(Uuid7),
})

export const AiAttachmentPayload = Schema.Struct({ chatId: Uuid7, id: Uuid7 })

export const AiClaimToolCallPayload = Schema.Struct({
  byUser: Schema.Boolean,
  chatId: Uuid7,
  toolCallId: Schema.String.check(
    Schema.isMinLength(1),
    Schema.isMaxLength(200)
  ),
  toolName: Schema.String.check(Schema.isMinLength(1)),
  windowId: Uuid7,
})

export const AiModelsPayload = Schema.Struct({
  agentIds: Schema.Array(Uuid7).check(Schema.isMaxLength(MAX_AI_PROVIDERS)),
})

export const AiStreamPayload = Schema.Struct({
  chatId: Uuid7,
  connectionResourceId: Uuid7,
  effort: Schema.optionalKey(chatEffort),
  failedProviders: Schema.optionalKey(FailedAgents),
  fast: Schema.optionalKey(Schema.Boolean),
  localTools: LocalTools,
  messages: Schema.Array(Schema.ObjectKeyword),
  model: Schema.optionalKey(Schema.String),
  providerId: Schema.optionalKey(Uuid7),
  subagent: Schema.optionalKey(
    Schema.Struct({
      parentChatId: Uuid7,
      title: Schema.String.check(Schema.isMaxLength(CHAT_LIMITS.subagentTitle)),
    })
  ),
})

export const AiTranscribePayload = Schema.Struct({
  // WARN(engine): Base64 on the wire and no media type, so the handler checks the WAV header.
  audio: Schema.Uint8Array.check(
    Schema.makeFilter((audio) => audio.byteLength <= MAX_AUDIO_BYTES, {
      expected: `a recording of at most ${MAX_AUDIO_BYTES} bytes`,
    })
  ),
})

export const AiWebSearchPayload = Schema.Struct({
  chatId: Uuid7,
  query: Schema.String.check(Schema.isMinLength(1), Schema.isMaxLength(500)),
})

const RowFields = {
  createdAt: Schema.Date,
  id: Schema.String,
  updatedAt: Schema.Date,
}

const Chat = SyncChange(
  Schema.Struct({
    ...RowFields,
    compactAt: Schema.NullOr(Schema.Number),
    compaction: Schema.NullOr(
      Schema.Struct({ summary: Schema.String, throughMessageId: Schema.String })
    ),
    connectionResourceId: Schema.String,
    parentChatId: Schema.NullOr(Schema.String),
    pinnedAt: Schema.NullOr(Schema.Date),
    title: Schema.NullOr(Schema.String),
  })
)

// WARN(contract): Metadata, parts and chunks are typed, never checked: the AI SDK leaves `undefined` keys, which the JSON codec refuses.
const ChatMessage = SyncChange(
  Schema.Struct({
    ...RowFields,
    chatId: Schema.String,
    metadata: Schema.NullOr(Output<AppMessageMetadata>()),
    role: Schema.Literals(['assistant', 'system', 'user']),
  })
)

const ChatMessagePart = SyncChange(
  Schema.Struct({
    ...RowFields,
    messageId: Schema.String,
    order: Schema.Number,
    part: Output<AppMessagePart>(),
  })
)

const ChatChunk = Output<UIMessageChunk>()

const Effort = Schema.Literals(CHAT_EFFORTS)

export const AiModels = Schema.Struct({
  maxCompactAt: Schema.Number,
  models: Schema.Array(
    Schema.Struct({
      available: Schema.Boolean,
      capability: Schema.NullOr(Schema.Number),
      cheap: Schema.Boolean,
      context: Schema.Number,
      created: Schema.NullOr(Schema.Number),
      defaultEffort: Effort,
      efforts: Schema.Array(Effort),
      id: Schema.String,
      name: Schema.String,
      price: Schema.NullOr(
        Schema.Struct({
          cacheRead: Schema.NullOr(Schema.Number),
          input: Schema.Number,
          output: Schema.Number,
        })
      ),
      provider: Schema.String,
      series: Schema.String,
      tier: Schema.Literals(['balanced', 'fast', 'flagship']),
      via: Schema.NullOr(Schema.String),
    })
  ),
})

export const StatementVerdict = Schema.NullOr(
  Schema.Union([
    Schema.Struct({
      autoRun: Schema.Boolean,
      judge: Schema.Literal('jev'),
      probability: Schema.Number,
    }),
    Schema.Struct({
      autoRun: Schema.Boolean,
      judge: Schema.Literal('fallback'),
    }),
  ])
)

export const WebSearchResult = Schema.Struct({
  answer: Schema.String,
  sources: Schema.Array(
    Schema.Struct({ title: Schema.String, url: Schema.String })
  ),
})

const NoChat = [ChatNotFound, ConnectionResourceNotFound]

const StartTurnError = [
  ...NoChat,
  AiBudgetSpent,
  ModelUnavailable,
  NoAiProvider,
  PaidCallsBusy,
  PinnedProviderUnavailable,
]

export const ChatRpcs = RpcGroup.make(
  Rpc.make('chats.events', {
    stream: true,
    success: Chat,
  }).middleware(Auth),
  Rpc.make('chats.remove', {
    payload: ChatsRemovePayload,
  }).middleware(Auth),
  Rpc.make('chats.saveAgentTurn', {
    error: Schema.Union([BadRequest, Conflict, NotFound, ...NoChat]),
    payload: ChatsSaveAgentTurnPayload,
  }).middleware(AiPermissions),
  Rpc.make('chats.sync', {
    payload: SyncPayload,
    success: Schema.mutable(Schema.Array(Chat)),
  }).middleware(Auth),
  Rpc.make('chats.update', {
    error: BadRequest,
    payload: ChatsUpdatePayload,
  }).middleware(AiPermissions),
  Rpc.make('chatsMessages.events', {
    stream: true,
    success: ChatMessage,
  }).middleware(Auth),
  Rpc.make('chatsMessages.sync', {
    payload: SyncPayload,
    success: Schema.mutable(Schema.Array(ChatMessage)),
  }).middleware(Auth),
  Rpc.make('chatsMessages.update', {
    error: NotFound,
    payload: ChatsMessagesUpdatePayload,
  }).middleware(AiPermissions),
  Rpc.make('chatsMessagesParts.events', {
    stream: true,
    success: ChatMessagePart,
  }).middleware(Auth),
  Rpc.make('chatsMessagesParts.sync', {
    payload: SyncPayload,
    success: Schema.mutable(Schema.Array(ChatMessagePart)),
  }).middleware(Auth),
  Rpc.make('ai.abortStream', {
    payload: ChatPayload,
  }).middleware(AiPermissions),
  Rpc.make('ai.attachStream', {
    error: Schema.Union(StartTurnError),
    payload: AiAttachStreamPayload,
    stream: true,
    success: ChatChunk,
  })
    .middleware(AiPermissions)
    .annotate(RequiredPermission, 'ai.chat.use'),
  Rpc.make('ai.attachment', {
    error: NotFound,
    payload: AiAttachmentPayload,
    success: Schema.String,
  }).middleware(Auth),
  Rpc.make('ai.callMcpTool', {
    error: Schema.Union([Conflict, NotFound]),
    payload: ToolCallPayload,
    success: Schema.Struct({ isError: Schema.Boolean, text: Schema.String }),
  })
    .middleware(AiPermissions)
    .annotate(RequiredPermission, 'ai.chat.use'),
  Rpc.make('ai.chatCost', {
    payload: ChatPayload,
    success: Schema.Number,
  }).middleware(AiPermissions),
  Rpc.make('ai.chatRunning', {
    payload: ChatPayload,
    success: Schema.Boolean,
  }).middleware(AiPermissions),
  Rpc.make('ai.claimToolCall', {
    payload: AiClaimToolCallPayload,
    success: Schema.Boolean,
  }).middleware(AiPermissions),
  Rpc.make('ai.compact', {
    error: InternalError,
    payload: ChatPayload,
    success: Schema.Boolean,
  })
    .middleware(PaidAi)
    .middleware(AiPermissions)
    .annotate(RequiredPermission, 'ai.chat.use'),
  Rpc.make('ai.judgeStatement', {
    error: Schema.Union([ConnectionResourceNotFound, TooManyRequests]),
    payload: ToolCallPayload,
    success: StatementVerdict,
  })
    .middleware(PaidAi)
    .middleware(AiPermissions)
    .annotate(RequiredPermission, 'ai.chat.use')
    .annotate(RateLimit, {
      key: 'ai-judge-statement',
      limit: 120,
      window: '1 hour',
    }),
  Rpc.make('ai.models', {
    payload: AiModelsPayload,
    success: AiModels,
  }).middleware(AiPermissions),
  Rpc.make('ai.stream', {
    error: Schema.Union([BadRequest, Conflict, NotFound, ...StartTurnError]),
    payload: AiStreamPayload,
    stream: true,
    success: ChatChunk,
  })
    .middleware(PaidAi)
    .middleware(AiPermissions)
    .annotate(RequiredPermission, 'ai.chat.use'),
  Rpc.make('ai.transcribe', {
    error: Schema.Union([BadRequest, DictationNotSupported, InternalError]),
    payload: AiTranscribePayload,
    success: Schema.String,
  })
    .middleware(PaidAi)
    .middleware(AiPermissions)
    .annotate(RequiredPermission, 'ai.chat.use'),
  Rpc.make('ai.webSearch', {
    error: Schema.Union([InternalError, NotFound, WebSearchNotSupported]),
    payload: AiWebSearchPayload,
    success: WebSearchResult,
  })
    .middleware(PaidAi)
    .middleware(AiPermissions)
    .annotate(RequiredPermission, 'ai.chat.use')
).middleware(RequestLog)
