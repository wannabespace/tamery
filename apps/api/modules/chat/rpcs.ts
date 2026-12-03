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
import { KeepAlive, Output } from '@tamery/shared/rpc'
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

export const ChatRow = Schema.Struct({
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

// WARN(contract): Metadata, parts and chunks are typed, never checked: the AI SDK leaves `undefined` keys, which the JSON codec refuses.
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
  Rpc.make('ChatEvents', {
    stream: true,
    success: Schema.Union([SyncChange(ChatRow), KeepAlive]),
  }).middleware(Auth),
  Rpc.make('RemoveChat', {
    payload: ChatsRemovePayload,
  }).middleware(Auth),
  Rpc.make('SaveAgentTurn', {
    error: Schema.Union([BadRequest, Conflict, NotFound, ...NoChat]),
    payload: ChatsSaveAgentTurnPayload,
  }).middleware(AiPermissions),
  Rpc.make('SyncChats', {
    payload: SyncPayload,
    success: Schema.Array(SyncChange(ChatRow)),
  }).middleware(Auth),
  Rpc.make('UpdateChat', {
    error: BadRequest,
    payload: ChatsUpdatePayload,
  }).middleware(AiPermissions),
  Rpc.make('ChatMessageEvents', {
    stream: true,
    success: Schema.Union([SyncChange(ChatMessageRow), KeepAlive]),
  }).middleware(Auth),
  Rpc.make('SyncChatMessages', {
    payload: SyncPayload,
    success: Schema.Array(SyncChange(ChatMessageRow)),
  }).middleware(Auth),
  Rpc.make('RateChatMessage', {
    error: NotFound,
    payload: ChatsMessagesUpdatePayload,
  }).middleware(AiPermissions),
  Rpc.make('ChatMessagePartEvents', {
    stream: true,
    success: Schema.Union([SyncChange(ChatMessagePartRow), KeepAlive]),
  }).middleware(Auth),
  Rpc.make('SyncChatMessageParts', {
    payload: SyncPayload,
    success: Schema.Array(SyncChange(ChatMessagePartRow)),
  }).middleware(Auth),
  Rpc.make('AbortChatStream', {
    payload: ChatPayload,
  }).middleware(AiPermissions),
  Rpc.make('AttachChatStream', {
    error: Schema.Union(StartTurnError),
    payload: AiAttachStreamPayload,
    stream: true,
    success: ChatChunk,
  })
    .middleware(AiPermissions)
    .annotate(RequiredPermission, 'ai.chat.use'),
  Rpc.make('GetChatAttachment', {
    error: NotFound,
    payload: AiAttachmentPayload,
    success: Schema.String,
  }).middleware(Auth),
  Rpc.make('CallMcpTool', {
    error: Schema.Union([Conflict, NotFound]),
    payload: ToolCallPayload,
    success: Schema.Struct({ isError: Schema.Boolean, text: Schema.String }),
  })
    .middleware(AiPermissions)
    .annotate(RequiredPermission, 'ai.chat.use'),
  Rpc.make('GetChatCost', {
    payload: ChatPayload,
    success: Schema.Number,
  }).middleware(AiPermissions),
  Rpc.make('IsChatRunning', {
    payload: ChatPayload,
    success: Schema.Boolean,
  }).middleware(AiPermissions),
  Rpc.make('ClaimToolCall', {
    payload: AiClaimToolCallPayload,
    success: Schema.Boolean,
  }).middleware(AiPermissions),
  Rpc.make('CompactChat', {
    error: InternalError,
    payload: ChatPayload,
    success: Schema.Boolean,
  })
    .middleware(PaidAi)
    .middleware(AiPermissions)
    .annotate(RequiredPermission, 'ai.chat.use'),
  Rpc.make('JudgeStatement', {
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
  Rpc.make('ListChatModels', {
    payload: AiModelsPayload,
    success: AiModels,
  }).middleware(AiPermissions),
  Rpc.make('StreamChat', {
    error: Schema.Union([BadRequest, Conflict, NotFound, ...StartTurnError]),
    payload: AiStreamPayload,
    stream: true,
    success: ChatChunk,
  })
    .middleware(PaidAi)
    .middleware(AiPermissions)
    .annotate(RequiredPermission, 'ai.chat.use'),
  Rpc.make('TranscribeDictation', {
    error: Schema.Union([BadRequest, DictationNotSupported, InternalError]),
    payload: AiTranscribePayload,
    success: Schema.String,
  })
    .middleware(PaidAi)
    .middleware(AiPermissions)
    .annotate(RequiredPermission, 'ai.chat.use'),
  Rpc.make('SearchWeb', {
    error: Schema.Union([InternalError, NotFound, WebSearchNotSupported]),
    payload: AiWebSearchPayload,
    success: WebSearchResult,
  })
    .middleware(PaidAi)
    .middleware(AiPermissions)
    .annotate(RequiredPermission, 'ai.chat.use')
).middleware(RequestLog)
