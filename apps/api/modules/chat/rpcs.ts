import { CHAT_LIMITS, DICTATION } from '@tamery/ai/limits'
import { chatEffort } from '@tamery/ai/models/settings'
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
import type { Handled } from '@tamery/shared/rpc'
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
import { SyncPayload } from '../../rpc/schemas'
import type * as ai from './routers/ai'
import type * as chats from './routers/chats'
import type * as chatsMessages from './routers/chats-messages'
import type * as chatsMessagesParts from './routers/chats-messages-parts'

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
    success: Output<Handled<typeof chats.events>>(),
  }).middleware(Auth),
  Rpc.make('chats.remove', {
    payload: ChatsRemovePayload,
    success: Output<Handled<typeof chats.remove>>(),
  }).middleware(Auth),
  Rpc.make('chats.saveAgentTurn', {
    error: Schema.Union([BadRequest, Conflict, NotFound, ...NoChat]),
    payload: ChatsSaveAgentTurnPayload,
    success: Output<Handled<typeof chats.saveAgentTurn>>(),
  }).middleware(AiPermissions),
  Rpc.make('chats.sync', {
    payload: SyncPayload,
    success: Output<Handled<typeof chats.sync>>(),
  }).middleware(Auth),
  Rpc.make('chats.update', {
    error: BadRequest,
    payload: ChatsUpdatePayload,
    success: Output<Handled<typeof chats.update>>(),
  }).middleware(AiPermissions),
  Rpc.make('chatsMessages.events', {
    stream: true,
    success: Output<Handled<typeof chatsMessages.events>>(),
  }).middleware(Auth),
  Rpc.make('chatsMessages.sync', {
    payload: SyncPayload,
    success: Output<Handled<typeof chatsMessages.sync>>(),
  }).middleware(Auth),
  Rpc.make('chatsMessages.update', {
    error: NotFound,
    payload: ChatsMessagesUpdatePayload,
    success: Output<Handled<typeof chatsMessages.update>>(),
  }).middleware(AiPermissions),
  Rpc.make('chatsMessagesParts.events', {
    stream: true,
    success: Output<Handled<typeof chatsMessagesParts.events>>(),
  }).middleware(Auth),
  Rpc.make('chatsMessagesParts.sync', {
    payload: SyncPayload,
    success: Output<Handled<typeof chatsMessagesParts.sync>>(),
  }).middleware(Auth),
  Rpc.make('ai.abortStream', {
    payload: ChatPayload,
    success: Output<Handled<typeof ai.abortStream>>(),
  }).middleware(AiPermissions),
  Rpc.make('ai.attachStream', {
    error: Schema.Union(StartTurnError),
    payload: AiAttachStreamPayload,
    stream: true,
    success: Output<Handled<typeof ai.attachStream>>(),
  })
    .middleware(AiPermissions)
    .annotate(RequiredPermission, 'ai.chat.use'),
  Rpc.make('ai.attachment', {
    error: NotFound,
    payload: AiAttachmentPayload,
    success: Output<Handled<typeof ai.attachment>>(),
  }).middleware(Auth),
  Rpc.make('ai.callMcpTool', {
    error: Schema.Union([Conflict, NotFound]),
    payload: ToolCallPayload,
    success: Output<Handled<typeof ai.callMcpTool>>(),
  })
    .middleware(AiPermissions)
    .annotate(RequiredPermission, 'ai.chat.use'),
  Rpc.make('ai.chatCost', {
    payload: ChatPayload,
    success: Output<Handled<typeof ai.chatCost>>(),
  }).middleware(AiPermissions),
  Rpc.make('ai.chatRunning', {
    payload: ChatPayload,
    success: Output<Handled<typeof ai.chatRunning>>(),
  }).middleware(AiPermissions),
  Rpc.make('ai.claimToolCall', {
    payload: AiClaimToolCallPayload,
    success: Output<Handled<typeof ai.claimToolCall>>(),
  }).middleware(AiPermissions),
  Rpc.make('ai.compact', {
    error: InternalError,
    payload: ChatPayload,
    success: Output<Handled<typeof ai.compact>>(),
  })
    .middleware(PaidAi)
    .middleware(AiPermissions)
    .annotate(RequiredPermission, 'ai.chat.use'),
  Rpc.make('ai.judgeStatement', {
    error: Schema.Union([ConnectionResourceNotFound, TooManyRequests]),
    payload: ToolCallPayload,
    success: Output<Handled<typeof ai.judgeStatement>>(),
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
    success: Output<Handled<typeof ai.models>>(),
  }).middleware(AiPermissions),
  Rpc.make('ai.stream', {
    error: Schema.Union([BadRequest, Conflict, NotFound, ...StartTurnError]),
    payload: AiStreamPayload,
    stream: true,
    success: Output<Handled<typeof ai.stream>>(),
  })
    .middleware(PaidAi)
    .middleware(AiPermissions)
    .annotate(RequiredPermission, 'ai.chat.use'),
  Rpc.make('ai.transcribe', {
    error: Schema.Union([BadRequest, DictationNotSupported, InternalError]),
    payload: AiTranscribePayload,
    success: Output<Handled<typeof ai.transcribe>>(),
  })
    .middleware(PaidAi)
    .middleware(AiPermissions)
    .annotate(RequiredPermission, 'ai.chat.use'),
  Rpc.make('ai.webSearch', {
    error: Schema.Union([InternalError, NotFound, WebSearchNotSupported]),
    payload: AiWebSearchPayload,
    success: Output<Handled<typeof ai.webSearch>>(),
  })
    .middleware(PaidAi)
    .middleware(AiPermissions)
    .annotate(RequiredPermission, 'ai.chat.use')
).middleware(RequestLog)
