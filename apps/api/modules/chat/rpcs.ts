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

const ToolCallId = Schema.String.check(Schema.isMaxLength(200))

const NoChat = [ChatNotFound, ConnectionResourceNotFound]

const StartTurnError = [
  ...NoChat,
  AiBudgetSpent,
  ModelUnavailable,
  NoAiProvider,
  PaidCallsBusy,
  PinnedProviderUnavailable,
]

export const ChatEvents = Rpc.make('ChatEvents', {
  stream: true,
  success: Schema.Union([SyncChange(ChatRow), KeepAlive]),
}).middleware(Auth)

export const RemoveChat = Rpc.make('RemoveChat', {
  payload: { id: Uuid7 },
}).middleware(Auth)

export const SaveAgentTurn = Rpc.make('SaveAgentTurn', {
  error: Schema.Union([BadRequest, Conflict, NotFound, ...NoChat]),
  payload: {
    chatId: Uuid7,
    connectionResourceId: Uuid7,
    messages: Schema.Array(Schema.Unknown).check(
      Schema.isMinLength(1),
      Schema.isMaxLength(2)
    ),
    providerId: Uuid7,
  },
}).middleware(AiPermissions)

export const SyncChats = Rpc.make('SyncChats', {
  payload: SyncPayload,
  success: Schema.Array(SyncChange(ChatRow)),
}).middleware(Auth)

/** WARN(contract): `compactAt` is bounds-checked by the handler: its maximum comes from the model list, which the app does not bundle. */
export const UpdateChat = Rpc.make('UpdateChat', {
  error: BadRequest,
  payload: {
    compactAt: Schema.optionalKey(Schema.NullOr(Schema.Int)),
    id: Schema.String.check(Schema.isUUID()),
    pinnedAt: Schema.optionalKey(Schema.NullOr(Schema.Date)),
    title: Schema.optionalKey(Schema.NullOr(Schema.String)),
  },
}).middleware(AiPermissions)

export const ChatMessageEvents = Rpc.make('ChatMessageEvents', {
  stream: true,
  success: Schema.Union([SyncChange(ChatMessageRow), KeepAlive]),
}).middleware(Auth)

export const SyncChatMessages = Rpc.make('SyncChatMessages', {
  payload: SyncPayload,
  success: Schema.Array(SyncChange(ChatMessageRow)),
}).middleware(Auth)

export const RateChatMessage = Rpc.make('RateChatMessage', {
  error: NotFound,
  payload: {
    id: Uuid7,
    rating: Schema.NullOr(Schema.Literals(['down', 'up'])),
  },
}).middleware(AiPermissions)

export const ChatMessagePartEvents = Rpc.make('ChatMessagePartEvents', {
  stream: true,
  success: Schema.Union([SyncChange(ChatMessagePartRow), KeepAlive]),
}).middleware(Auth)

export const SyncChatMessageParts = Rpc.make('SyncChatMessageParts', {
  payload: SyncPayload,
  success: Schema.Array(SyncChange(ChatMessagePartRow)),
}).middleware(Auth)

export const AbortChatStream = Rpc.make('AbortChatStream', {
  payload: { chatId: Uuid7 },
}).middleware(AiPermissions)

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

export const GetChatAttachment = Rpc.make('GetChatAttachment', {
  error: NotFound,
  payload: { chatId: Uuid7, id: Uuid7 },
  success: Schema.String,
}).middleware(Auth)

export const CallMcpTool = Rpc.make('CallMcpTool', {
  error: Schema.Union([Conflict, NotFound]),
  payload: { chatId: Uuid7, toolCallId: ToolCallId },
  success: Schema.Struct({ isError: Schema.Boolean, text: Schema.String }),
})
  .middleware(AiPermissions)
  .annotate(RequiredPermission, 'ai.chat.use')

export const GetChatCost = Rpc.make('GetChatCost', {
  payload: { chatId: Uuid7 },
  success: Schema.Number,
}).middleware(AiPermissions)

export const IsChatRunning = Rpc.make('IsChatRunning', {
  payload: { chatId: Uuid7 },
  success: Schema.Boolean,
}).middleware(AiPermissions)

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

export const CompactChat = Rpc.make('CompactChat', {
  error: InternalError,
  payload: { chatId: Uuid7 },
  success: Schema.Boolean,
})
  .middleware(PaidAi)
  .middleware(AiPermissions)
  .annotate(RequiredPermission, 'ai.chat.use')

export const JudgeStatement = Rpc.make('JudgeStatement', {
  error: Schema.Union([ConnectionResourceNotFound, TooManyRequests]),
  payload: { chatId: Uuid7, toolCallId: ToolCallId },
  success: Schema.NullOr(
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
  ),
})
  .middleware(PaidAi)
  .middleware(AiPermissions)
  .annotate(RequiredPermission, 'ai.chat.use')
  .annotate(RateLimit, {
    by: 'user',
    key: 'ai-judge-statement',
    limit: 120,
    window: '1 hour',
  })

export const ListChatModels = Rpc.make('ListChatModels', {
  payload: {
    agentIds: Schema.Array(Uuid7).check(Schema.isMaxLength(MAX_AI_PROVIDERS)),
  },
  success: Schema.Struct({
    maxCompactAt: Schema.Number,
    models: Schema.Array(
      Schema.Struct({
        available: Schema.Boolean,
        capability: Schema.NullOr(Schema.Number),
        cheap: Schema.Boolean,
        context: Schema.Number,
        created: Schema.NullOr(Schema.Number),
        defaultEffort: Schema.Literals(CHAT_EFFORTS),
        efforts: Schema.Array(Schema.Literals(CHAT_EFFORTS)),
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
  }),
}).middleware(AiPermissions)

export const StreamChat = Rpc.make('StreamChat', {
  error: Schema.Union([BadRequest, Conflict, NotFound, ...StartTurnError]),
  payload: {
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
        title: Schema.String.check(
          Schema.isMaxLength(CHAT_LIMITS.subagentTitle)
        ),
      })
    ),
  },
  stream: true,
  success: ChatChunk,
})
  .middleware(PaidAi)
  .middleware(AiPermissions)
  .annotate(RequiredPermission, 'ai.chat.use')

const WAV_HEADER_BYTES = 44
const MAX_AUDIO_BYTES =
  WAV_HEADER_BYTES + DICTATION.sampleRate * 2 * (DICTATION.seconds + 1)

export const TranscribeDictation = Rpc.make('TranscribeDictation', {
  error: Schema.Union([BadRequest, DictationNotSupported, InternalError]),
  payload: {
    // WARN(engine): Base64 on the wire and no media type, so the handler checks the WAV header.
    audio: Schema.Uint8Array.check(
      Schema.makeFilter((audio) => audio.byteLength <= MAX_AUDIO_BYTES, {
        expected: `a recording of at most ${MAX_AUDIO_BYTES} bytes`,
      })
    ),
  },
  success: Schema.String,
})
  .middleware(PaidAi)
  .middleware(AiPermissions)
  .annotate(RequiredPermission, 'ai.chat.use')

export const SearchWeb = Rpc.make('SearchWeb', {
  error: Schema.Union([InternalError, NotFound, WebSearchNotSupported]),
  payload: {
    chatId: Uuid7,
    query: Schema.String.check(Schema.isMinLength(1), Schema.isMaxLength(500)),
  },
  success: Schema.Struct({
    answer: Schema.String,
    sources: Schema.Array(
      Schema.Struct({ title: Schema.String, url: Schema.String })
    ),
  }),
})
  .middleware(PaidAi)
  .middleware(AiPermissions)
  .annotate(RequiredPermission, 'ai.chat.use')

export const ChatRpcs = RpcGroup.make(
  ChatEvents,
  RemoveChat,
  SaveAgentTurn,
  SyncChats,
  UpdateChat,
  ChatMessageEvents,
  SyncChatMessages,
  RateChatMessage,
  ChatMessagePartEvents,
  SyncChatMessageParts,
  AbortChatStream,
  AttachChatStream,
  GetChatAttachment,
  CallMcpTool,
  GetChatCost,
  IsChatRunning,
  ClaimToolCall,
  CompactChat,
  JudgeStatement,
  ListChatModels,
  StreamChat,
  TranscribeDictation,
  SearchWeb
).middleware(RequestLog)
