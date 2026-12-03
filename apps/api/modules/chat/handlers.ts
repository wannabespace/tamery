import {
  ChatStream,
  judgeStatement,
  searchWeb,
  transcribe,
} from '@tamery/ai/features'
import { CHAT_LIMITS } from '@tamery/ai/limits'
import type { AppUIMessage } from '@tamery/ai/message'
import {
  isLeadTurn,
  isMcpToolPart,
  isRelayed,
  isSqlRun,
  textFromMessage,
  waitsForUser,
} from '@tamery/ai/message'
import {
  chatModels,
  chatModelVariations,
  compactAt,
  dictationFor,
  getModelCapabilities,
  getModelListing,
  MAX_COMPACT_AT,
  servesModel,
} from '@tamery/ai/models'
import { AiFeature } from '@tamery/ai/usage'
import {
  aiUsage,
  chats,
  chatsMessages,
  chatsMessagesParts,
} from '@tamery/db/schema'
import { additiveOnly as mongoAdditiveOnly } from '@tamery/mongo/effects'
import { parseAttachmentRef } from '@tamery/shared/attachments'
import { getDialect, isSqlDialect } from '@tamery/shared/enums/connection-type'
import { AiBudgetSpent, NoAiProvider } from '@tamery/shared/errors/billing'
import {
  DictationNotSupported,
  PinnedProviderUnavailable,
  WebSearchNotSupported,
} from '@tamery/shared/errors/chat'
import {
  BadRequest,
  Conflict,
  InternalError,
  NotFound,
} from '@tamery/shared/errors/http'
import { safeStorage } from '@tamery/shared/safe-storage'
import { omit, pick } from '@tamery/shared/utils'
import { additiveOnly, dialects } from '@tamery/sql'
import { validateUIMessages } from 'ai'
import { and, eq, getColumns, inArray, or, sum } from 'drizzle-orm'
import { Effect, Option, Schedule, Schema, Stream } from 'effect'

import { withAbortSignal } from '~/lib/abort-signal'
import { AiProviders } from '~/modules/billing'
import { McpServers } from '~/modules/mcp-servers'
import { BackgroundWork } from '~/platform/background'
import { Db } from '~/platform/db'
import { AiAccess, CurrentSession, Payer } from '~/rpc/context'
import { requirePermission } from '~/rpc/permissions'
import {
  createEvents,
  createSync,
  createUserScopedSync,
  idIn,
} from '~/rpc/sync'

import { Attachments } from './attachments'
import { ChatCompaction } from './compaction'
import { namedAgents } from './failed-agents'
import { ChatPersist } from './persist'
import {
  chatsChannel,
  chatsMessagesChannel,
  chatsMessagesPartsChannel,
} from './publishers'
import { ChatRpcs } from './rpcs'
import { ChatRow } from './rpcs/chat-events'
import { ChatMessageRow } from './rpcs/chat-message-events'
import { ChatMessagePartRow } from './rpcs/chat-message-part-events'
import { FailedAgents } from './rpcs/stream-chat'
import { ChatSession } from './session'
import { ChatTurn } from './turn'

type PartType = AppUIMessage['parts'][number]['type']

const ASKED_PARTS = new Set<PartType>(['text'])
const ANSWER_PARTS = new Set<PartType>([
  'dynamic-tool',
  'reasoning',
  'step-start',
  'text',
])

const agentMetadata = Schema.toStandardSchemaV1(
  Schema.UndefinedOr(
    Schema.Struct({
      failedProviders: Schema.optional(FailedAgents),
      finishedAt: Schema.optional(Schema.Number),
      startedAt: Schema.optional(Schema.Number),
    })
  )
)

const holdsOnly = (message: AppUIMessage, types: ReadonlySet<PartType>) =>
  message.parts.every((part) => types.has(part.type))

const isAttachmentId = Schema.is(Schema.String.check(Schema.isUUID(7)))
const isCompactAt = Schema.is(Schema.NullOr(compactAt))

const STORED_CALL_TRIES = 40
const STORED_CALL_POLL = '250 millis'
const judgedCallPoll = Schedule.spaced(250).pipe(
  Schedule.upTo({ duration: 10_000 })
)

const invalidMessages = () => new BadRequest({ message: 'Invalid messages' })
const busy = () =>
  new Conflict({ message: 'This chat is already generating an answer.' })
const toolGone = () =>
  new NotFound({
    message:
      'This tool is no longer available. Check the app in Settings → AI.',
  })
const ATTACHMENT_ERRORS = {
  BAD_REQUEST: invalidMessages,
  NOT_FOUND: () =>
    new NotFound({
      message:
        'An attached file is no longer available. Remove it and send again.',
    }),
}

/** WARN(sync): Unpinned, it answers what `PaidAi` does, so a question restarted on reopen fails like one just sent. */
const getUnpaidError = (
  access: Pick<AiAccess['Service'], 'aiProviders' | 'subscription'>,
  providerId?: string
) => {
  const offered =
    providerId === undefined
      ? access.aiProviders
      : (access.aiProviders?.filter(({ id }) => id === providerId) ?? [])
  if (providerId !== undefined && offered?.[0]?.kind !== 'tamery') {
    return new PinnedProviderUnavailable()
  }
  return !offered ||
    (!!access.subscription && offered.some(({ kind }) => kind === 'tamery'))
    ? new AiBudgetSpent()
    : new NoAiProvider()
}

// WARN(security): Only a call Tamery's own model made in the latest answer, never an agent's part the window saved or an older turn's call.
const findPendingCall = (messages: AppUIMessage[], toolCallId: string) => {
  const answer = messages.at(-1)
  if (answer?.role !== 'assistant' || !isLeadTurn({ messages })) {
    return null
  }
  return (
    answer.parts
      .filter(isMcpToolPart)
      .find(
        (part) =>
          part.toolCallId === toolCallId && part.state === 'input-available'
      ) ?? null
  )
}

// WARN(security): The request is read only up to the call's own answer: a later user message never approves an older pending call.
const pendingExecute = (messages: AppUIMessage[], toolCallId: string) => {
  const isCall = (part: AppUIMessage['parts'][number]) =>
    part.type === 'tool-execute' &&
    part.toolCallId === toolCallId &&
    part.state === 'input-available'
  const index = messages.findLastIndex(
    (message) => message.role === 'assistant' && message.parts.some(isCall)
  )
  const call = messages[index]?.parts.findLast(isCall)
  return call?.type === 'tool-execute' && call.state === 'input-available'
    ? { call, messages: messages.slice(0, index + 1) }
    : null
}

const fromAnswer = <A>(answer: ReadableStream<A> | null) =>
  answer
    ? Stream.fromReadableStream({
        evaluate: () => answer,
        onError: (cause) => cause,
      }).pipe(Stream.orDie)
    : Stream.empty

export const chatHandlers = ChatRpcs.toLayer(
  Effect.gen(function* makeChatHandlers() {
    const aiProviders = yield* AiProviders
    const attachments = yield* Attachments
    const background = yield* BackgroundWork
    const chatCompaction = yield* ChatCompaction
    const chatEvents = yield* chatsChannel
    const chatSession = yield* ChatSession
    const chatStream = yield* ChatStream
    const chatTurn = yield* ChatTurn
    const db = yield* Db
    const mcpServers = yield* McpServers
    const persist = yield* ChatPersist

    // WARN(security): Never a remote URL: the model provider would fetch it on the user's behalf.
    const getAttachmentsError = Effect.fn(function* getAttachmentsError(
      chatId: string,
      message: AppUIMessage
    ) {
      const files = message.parts.filter((part) => part.type === 'file')
      if (files.length > CHAT_LIMITS.attachments) {
        return 'BAD_REQUEST'
      }
      const errors = yield* Effect.all(
        files.map((file) => {
          const ref = parseAttachmentRef(file.url)
          const prefix = `data:${file.mediaType};base64,`
          if (
            !CHAT_LIMITS.attachmentTypes.has(file.mediaType) ||
            (ref
              ? ref.chatId !== chatId || !isAttachmentId(ref.id)
              : !file.url.startsWith(prefix) ||
                ((file.url.length - prefix.length) * 3) / 4 >
                  CHAT_LIMITS.attachmentBytes)
          ) {
            return Effect.succeed('BAD_REQUEST' as const)
          }
          return ref
            ? attachments
                .exists(ref)
                .pipe(
                  Effect.map((exists) =>
                    exists ? null : ('NOT_FOUND' as const)
                  )
                )
            : Effect.succeed(null)
        }),
        { concurrency: 'unbounded' }
      )
      return (
        errors.find((error) => error === 'BAD_REQUEST') ??
        errors.find(Boolean) ??
        null
      )
    })

    return ChatRpcs.of({
      ChatEvents: createEvents(chatsChannel),
      RemoveChat: (input) =>
        Effect.gen(function* removeChat() {
          const { user } = yield* CurrentSession
          const removed = yield* db
            .select({ id: chats.id })
            .from(chats)
            .where(
              and(
                eq(chats.userId, user.id),
                or(eq(chats.id, input.id), eq(chats.parentChatId, input.id))
              )
            )
          // WARN(race): Stop before deleting: the delete cascades to subagents, and a stream whose chat is gone is no longer `owned` by anyone who could stop it.
          yield* Effect.forEach(
            removed,
            ({ id }) =>
              Effect.andThen(
                persist.markStopped({ chatId: id, userId: user.id }),
                chatStream.stop(id)
              ),
            { concurrency: 'unbounded', discard: true }
          )
          yield* db
            .delete(chats)
            .where(and(eq(chats.id, input.id), eq(chats.userId, user.id)))
          yield* chatEvents.publish(user.id, { key: input.id, type: 'delete' })
        }),
      // WARN(security): Stores the user's own agent's work unpaid: only parts no Tamery tool or judge reads, timing and failed agents by id; the server writes the rest.
      SaveAgentTurn: (input) =>
        Effect.gen(function* saveAgentTurn() {
          const { user } = yield* CurrentSession
          const access = yield* AiAccess
          yield* requirePermission('ai.chat.use')
          const agent = access.aiProviders
            ?.flatMap((row) => (row.kind === 'agent' ? [row] : []))
            .find(({ id }) => id === input.providerId)
          if (!agent) {
            return yield* new NotFound({
              message: 'This agent is no longer in Settings → AI.',
            })
          }
          const [asked, answer] = (yield* Effect.tryPromise(() =>
            validateUIMessages<AppUIMessage>({
              messages: input.messages,
              metadataSchema: agentMetadata,
            })
          ).pipe(Effect.catch(() => Effect.fail(invalidMessages())))).map(
            ({ metadata, ...message }) => ({
              ...message,
              metadata: {
                ...pick(metadata ?? {}, ['finishedAt', 'startedAt']),
                ...(metadata?.failedProviders && {
                  failedProviders: namedAgents(
                    access.aiProviders,
                    metadata.failedProviders
                  ),
                }),
                provider: {
                  id: agent.id,
                  kind: 'agent' as const,
                  name: agent.name,
                },
              },
            })
          )
          if (
            asked?.role !== 'user' ||
            !holdsOnly(asked, ASKED_PARTS) ||
            (answer &&
              (answer.role !== 'assistant' ||
                answer.parts.length === 0 ||
                !holdsOnly(answer, ANSWER_PARTS)))
          ) {
            return yield* invalidMessages()
          }
          const owner = { chatId: input.chatId, userId: user.id }
          yield* chatSession.ensureChat({
            ...owner,
            connectionResourceId: input.connectionResourceId,
          })
          const turn = yield* chatStream.begin(input.chatId)
          if (!turn) {
            return yield* busy()
          }
          const publish = yield* db
            .transaction(() =>
              Effect.all([
                persist.truncateFrom({ ...owner, messageId: asked.id }),
                persist.persistMessage({ ...owner, message: asked }),
                ...(answer
                  ? [persist.persistMessage({ ...owner, message: answer })]
                  : []),
              ])
            )
            .pipe(Effect.ensuring(turn.release))
          yield* Effect.all(publish, { discard: true })
          if (answer) {
            const since = new Date(
              Math.min(answer.metadata?.startedAt ?? Date.now(), Date.now())
            )
            yield* Effect.all(
              [
                aiProviders.recordStatus(user.id, agent.id, null, since),
                ...(answer.metadata?.failedProviders ?? []).map(
                  ({ id, status }) =>
                    aiProviders.recordStatus(user.id, id, status, since)
                ),
              ],
              { discard: true }
            )
          }
        }),
      SyncChats: createUserScopedSync(chats, ChatRow),
      UpdateChat: ({ id, ...changes }) =>
        Effect.gen(function* updateChat() {
          const { user } = yield* CurrentSession
          yield* requirePermission('ai.chat.use')
          if (
            changes.compactAt !== undefined &&
            !isCompactAt(changes.compactAt)
          ) {
            return yield* new BadRequest()
          }
          const [chat] = yield* db
            .update(chats)
            .set(changes)
            .where(and(eq(chats.id, id), eq(chats.userId, user.id)))
            .returning()
          if (chat) {
            yield* chatEvents.publish(user.id, { type: 'update', value: chat })
          }
        }),
      ChatMessageEvents: createEvents(chatsMessagesChannel),
      SyncChatMessages: createSync(ChatMessageRow, (database, userId) => {
        const owned = eq(chats.userId, userId)
        return {
          rows: (ids) =>
            database
              .select(getColumns(chatsMessages))
              .from(chatsMessages)
              .innerJoin(chats, eq(chatsMessages.chatId, chats.id))
              .where(and(owned, idIn(chatsMessages.id, ids))),
          versions: database
            .select({
              id: chatsMessages.id,
              updatedAt: chatsMessages.updatedAt,
            })
            .from(chatsMessages)
            .innerJoin(chats, eq(chatsMessages.chatId, chats.id))
            .where(owned),
        }
      }),
      RateChatMessage: (input) =>
        Effect.gen(function* rateChatMessage() {
          const { user } = yield* CurrentSession
          yield* requirePermission('ai.chat.use')
          const updated = yield* persist.patchMetadata({
            patch: { rating: input.rating ?? undefined },
            userId: user.id,
            where: and(
              eq(chatsMessages.id, input.id),
              inArray(
                chatsMessages.chatId,
                db
                  .select({ id: chats.id })
                  .from(chats)
                  .where(eq(chats.userId, user.id))
              )
            ),
          })
          if (!updated) {
            return yield* new NotFound({ message: 'Chat message not found' })
          }
        }),
      ChatMessagePartEvents: createEvents(chatsMessagesPartsChannel),
      SyncChatMessageParts: createSync(
        ChatMessagePartRow,
        (database, userId) => {
          const owned = eq(chats.userId, userId)
          const ofMessage = eq(chatsMessagesParts.messageId, chatsMessages.id)
          const ofChat = eq(chatsMessages.chatId, chats.id)
          return {
            rows: (ids) =>
              database
                .select(getColumns(chatsMessagesParts))
                .from(chatsMessagesParts)
                .innerJoin(chatsMessages, ofMessage)
                .innerJoin(chats, ofChat)
                .where(and(owned, idIn(chatsMessagesParts.id, ids))),
            versions: database
              .select({
                id: chatsMessagesParts.id,
                updatedAt: chatsMessagesParts.updatedAt,
              })
              .from(chatsMessagesParts)
              .innerJoin(chatsMessages, ofMessage)
              .innerJoin(chats, ofChat)
              .where(owned),
          }
        }
      ),
      AbortChatStream: ({ chatId }) =>
        Effect.gen(function* abortChatStream() {
          const { user } = yield* CurrentSession
          yield* requirePermission('ai.chat.use')
          if (!(yield* chatSession.owned(chatId, user.id))) {
            return
          }
          // WARN(race): Flag first: the stopped answer's `onFinish` reads the flag to skip its paid suggestion.
          yield* persist.markStopped({ chatId, userId: user.id })
          yield* chatStream.stop(chatId)
        }),
      AttachChatStream: (input) =>
        Stream.unwrap(
          Effect.gen(function* attachChatStream() {
            const { user } = yield* CurrentSession
            const owned = yield* chatSession.owned(input.chatId, user.id)
            if (!owned) {
              return null
            }
            const active = yield* chatStream.resume(input.chatId)
            if (active) {
              return active
            }
            const last = yield* db.query.chatsMessages.findFirst({
              columns: { metadata: true, role: true },
              orderBy: { createdAt: 'desc', id: 'desc' },
              where: { chatId: { eq: input.chatId } },
            })
            // WARN(contract): A question a coding agent took (`SaveAgentTurn` names it on the question) runs on the user's computer: restarting it here would answer twice and bill the user.
            if (
              last?.role !== 'user' ||
              last.metadata?.stopped ||
              last.metadata?.provider?.kind === 'agent'
            ) {
              return null
            }
            const access = yield* AiAccess
            const payer = yield* aiProviders.payFor(
              { ...access, user },
              input.providerId
            )
            if (!payer) {
              return yield* getUnpaidError(access, input.providerId)
            }
            const chat = yield* chatSession.ensureChat({
              chatId: input.chatId,
              connectionResourceId: owned.connectionResourceId,
              userId: user.id,
            })
            const restarted = yield* chatTurn.start({
              chat: {
                ...chat,
                compactAt: chat.compactAt ?? user.chatCompactAt ?? null,
              },
              chatId: input.chatId,
              localTools: input.localTools,
              payer,
              settings: input,
              userId: user.id,
            })
            return restarted ?? (yield* chatStream.resume(input.chatId))
          }).pipe(Effect.map(fromAnswer))
        ),
      GetChatAttachment: (input) =>
        Effect.gen(function* getChatAttachment() {
          const { user } = yield* CurrentSession
          const owned = yield* chatSession.owned(input.chatId, user.id)
          const bytes =
            owned &&
            (yield* attachments
              .read(input)
              .pipe(Effect.catchCause(() => Effect.succeed(null))))
          if (!bytes) {
            return yield* new NotFound({ message: 'Attachment not found' })
          }
          return Buffer.from(bytes).toString('base64')
        }),
      CallMcpTool: (input) =>
        Effect.gen(function* callMcpTool() {
          const { user } = yield* CurrentSession
          const chat = yield* db.query.chats.findFirst({
            columns: { parentChatId: true },
            where: { id: { eq: input.chatId }, userId: { eq: user.id } },
          })
          if (!chat || chat.parentChatId) {
            return yield* toolGone()
          }
          // WARN(race): The window can press Run before the server stores the answer that made the call, so wait for it while the turn runs.
          const call = yield* persist
            .loadMessages({ chatId: input.chatId, userId: user.id })
            .pipe(
              Effect.map((messages) =>
                findPendingCall(messages, input.toolCallId)
              ),
              Effect.filterOrFail((found) => found !== null, toolGone),
              Effect.retry({
                schedule: Schedule.spaced(STORED_CALL_POLL),
                times: STORED_CALL_TRIES,
                while: () => chatStream.isRunning(input.chatId),
              })
            )
          const called = yield* mcpServers.call(user.id, {
            args: call.input,
            chatId: input.chatId,
            toolCallId: input.toolCallId,
            toolName: call.toolName,
          })
          if (called.kind === 'missing') {
            return yield* toolGone()
          }
          if (called.kind === 'claimed') {
            return yield* new Conflict({
              message: 'This tool call already ran, here or in another window.',
            })
          }
          return called.result
        }),
      GetChatCost: ({ chatId }) =>
        Effect.gen(function* getChatCost() {
          const { user } = yield* CurrentSession
          yield* requirePermission('ai.chat.use')
          const [row] = yield* db
            .select({ cost: sum(aiUsage.cost).mapWith(Number) })
            .from(aiUsage)
            .innerJoin(chats, eq(aiUsage.chatId, chats.id))
            .where(
              and(
                eq(chats.userId, user.id),
                or(eq(chats.id, chatId), eq(chats.parentChatId, chatId))
              )
            )
          return row?.cost ?? 0
        }),
      IsChatRunning: ({ chatId }) =>
        Effect.gen(function* isChatRunning() {
          const { user } = yield* CurrentSession
          yield* requirePermission('ai.chat.use')
          if (!(yield* chatSession.owned(chatId, user.id))) {
            return false
          }
          return yield* chatStream.isRunning(chatId)
        }),
      ClaimToolCall: (input) =>
        Effect.gen(function* claimToolCall() {
          const { user } = yield* CurrentSession
          yield* requirePermission('ai.chat.use')
          if (!(yield* chatSession.owned(input.chatId, user.id))) {
            return false
          }
          const stopped =
            waitsForUser(input.toolName) &&
            (yield* persist.isStopped(input.chatId))
          // WARN(race): A window in Auto may not have heard of Stop yet, so after it only the user's Run or answer takes a change or a question, and resumes the turn.
          if (stopped && !input.byUser) {
            return false
          }
          return yield* chatStream.claimToolCall({ ...input, resumes: stopped })
        }),
      CompactChat: ({ chatId }) =>
        Effect.gen(function* compactChat() {
          const { user } = yield* CurrentSession
          const payer = yield* Payer
          const owner = { chatId, userId: user.id }
          const history = yield* persist.loadMessages(owner)
          if (history.length === 0) {
            return false
          }
          const sent = yield* attachments.forModel(history)
          const previous = yield* chatCompaction.get(owner)
          const next = yield* payer
            .answer(
              { ...owner, feature: AiFeature.Chat },
              (provider, telemetry) =>
                chatCompaction.compact({
                  ...owner,
                  history: sent,
                  key: provider.key,
                  previous,
                  signal: null,
                  telemetry,
                })
            )
            .pipe(
              Effect.catchTag(['ProviderFailure', 'ProviderRefused'], () =>
                Effect.fail(
                  new InternalError({
                    message: 'Compacting failed. Try again.',
                  })
                )
              )
            )
          return Option.exists(
            next,
            (compacted) =>
              !!compacted &&
              compacted.throughMessageId !== previous?.throughMessageId
          )
        }),
      JudgeStatement: (input) =>
        Effect.gen(function* judgeChatStatement() {
          const { user } = yield* CurrentSession
          const payer = yield* Payer
          const chat = yield* chatSession.owned(input.chatId, user.id)
          if (!chat) {
            return null
          }
          // WARN(race): The window asks while the step still streams: `onEnd` stores the call before the stream gives the chat back.
          yield* chatStream
            .isRunning(input.chatId)
            .pipe(Effect.repeat({ schedule: judgedCallPoll, while: Boolean }))
          const stored = pendingExecute(
            yield* persist.loadMessages({
              chatId: input.chatId,
              userId: user.id,
            }),
            input.toolCallId
          )
          if (!stored) {
            return null
          }
          // WARN(security): Judge only stored data: the client only names the call.
          const connection = yield* chatSession.connection({
            connectionResourceId: chat.connectionResourceId,
            userId: user.id,
          })
          const { statement } = stored.call.input
          // WARN(security): Auto runs the whole statement, so one longer than the judge reads must wait for Run; one using a safe storage entry always does.
          if (
            stored.call.input.connectionId !== connection.id ||
            statement.length > CHAT_LIMITS.excerpt ||
            safeStorage.names(statement).length > 0
          ) {
            return null
          }
          const { messages } = stored
          const asked = messages.findLastIndex(
            (message) => message.role === 'user' && !isSqlRun(message)
          )
          const answers = messages
            .slice(asked + 1)
            .flatMap(({ parts }) => parts)
            .flatMap((part) =>
              part.type === 'tool-ask_user' && part.state === 'output-available'
                ? part.output.answers
                : []
            )
            .map(({ answer, question }) => `${question} ${answer.join(', ')}`)
          const asking = messages[asked] ?? { parts: [] }
          const asks = textFromMessage(asking)
          // WARN(security): A subagent's first message is the task its parent agent wrote, no request of the user's.
          const isTask =
            !!chat.parentChatId &&
            asked === messages.findIndex(({ role }) => role === 'user')
          if (!asks || isRelayed(asking) || isTask) {
            return null
          }
          const request = [asks, ...answers]
            .join('\n')
            .slice(0, CHAT_LIMITS.excerpt)
          const proposal = textFromMessage(
            messages.findLast(
              (message, index) => index < asked && message.role === 'assistant'
            ) ?? { parts: [] }
          ).slice(-CHAT_LIMITS.excerpt)
          const dialect = getDialect(connection.type)
          const scope = {
            chatId: input.chatId,
            feature: AiFeature.ApprovalJudge,
            userId: user.id,
          }
          const additive = isSqlDialect(dialect)
            ? additiveOnly(statement, dialects[dialect])
            : mongoAdditiveOnly(statement)
          // WARN(security): Never an endpoint: whether a change runs unreviewed is not left to an arbitrary model.
          const judged = yield* withAbortSignal((signal) =>
            payer.answer(scope, (provider, telemetry) =>
              provider.kind === 'endpoint'
                ? null
                : judgeStatement({
                    additive,
                    dialect,
                    key: provider.key,
                    onJevUsage: payer.recordJev(scope, provider),
                    proposal,
                    request,
                    signal,
                    statement,
                    telemetry,
                  })
            )
          )
          return Option.getOrNull(judged)
        }),
      ListChatModels: ({ agentIds }) =>
        Effect.gen(function* listChatModels() {
          const { user } = yield* CurrentSession
          const access = yield* AiAccess
          const payable = yield* aiProviders.payable({ ...access, user })
          // WARN(contract): An agent answers only on the computer it was added on, named in `agentIds`.
          const answering = payable.filter(
            ({ agentId, kind }) =>
              kind !== 'agent' || agentIds.includes(agentId)
          )
          const [listing, capability] = yield* Effect.all(
            [getModelListing(), getModelCapabilities()],
            { concurrency: 'unbounded' }
          )
          return {
            maxCompactAt: MAX_COMPACT_AT,
            models: chatModels.map((model) => {
              const lead = answering.find((row) => servesModel(row, model))
              return {
                ...chatModelVariations(model.id),
                ...listing(model.id),
                available: !!lead,
                capability: capability(model.id),
                cheap: 'cheap' in model,
                id: model.id,
                name: model.name,
                provider: model.provider,
                series: model.series,
                tier: model.tier,
                via: lead?.id ?? null,
              }
            }),
          }
        }),
      StreamChat: (input) =>
        Stream.unwrap(
          Effect.gen(function* streamChat() {
            const { user } = yield* CurrentSession
            const access = yield* AiAccess
            const messages = yield* Effect.tryPromise(() =>
              validateUIMessages<AppUIMessage>({ messages: input.messages })
            ).pipe(Effect.catch(() => Effect.fail(invalidMessages())))
            const turn = messages.at(-1)
            if (!turn || turn.role === 'system') {
              return yield* invalidMessages()
            }
            const chat = yield* chatSession.ensureChat({
              chatId: input.chatId,
              connectionResourceId: input.connectionResourceId,
              subagent: input.subagent,
              userId: user.id,
            })
            const attachmentsError = yield* getAttachmentsError(
              input.chatId,
              turn
            )
            if (attachmentsError) {
              return yield* ATTACHMENT_ERRORS[attachmentsError]()
            }
            const owner = { chatId: input.chatId, userId: user.id }
            const failed = namedAgents(
              access.aiProviders,
              input.failedProviders
            )
            const payer = input.providerId
              ? yield* aiProviders.payFor({ ...access, user }, input.providerId)
              : yield* Payer
            if (!payer) {
              return yield* getUnpaidError(access, input.providerId)
            }
            const since = new Date()
            for (const agent of failed) {
              yield* background.fork(
                aiProviders.recordStatus(user.id, agent.id, agent.status, since)
              )
            }
            const startTurn = Effect.suspend(() =>
              chatTurn.start({
                ...owner,
                chat: {
                  ...chat,
                  compactAt: chat.compactAt ?? user.chatCompactAt ?? null,
                },
                failedProviders: failed,
                localTools: input.localTools,
                payer,
                persistTurn: Effect.gen(function* persistTurn() {
                  if (turn.role !== 'user') {
                    const accepted = yield* persist.persistToolOutputs({
                      ...owner,
                      message: turn,
                    })
                    return accepted ? undefined : yield* invalidMessages()
                  }
                  const stored = yield* attachments.store(input.chatId, turn)
                  // WARN(race): Truncate and store commit together: a failure in between would delete the old turn on every device and store no new one.
                  const publish = yield* db.transaction(() =>
                    Effect.all([
                      persist.truncateFrom({ ...owner, messageId: turn.id }),
                      // WARN(security): A user turn's metadata is the server's: `stopped` and `provider` steer later turns, so the window's copy is dropped.
                      persist.persistMessage({
                        ...owner,
                        message: omit(stored.message, ['metadata']),
                      }),
                    ])
                  )
                  yield* Effect.all(publish, { discard: true })
                  yield* background.fork(stored.copy)
                }),
                settings: input,
              })
            )
            const started = yield* startTurn
            if (started) {
              return started
            }
            // WARN(race): Another chat's message to a chat that is answering is refused, never joined: its sender would read someone else's answer as the reply.
            if (turn.role === 'user' && isRelayed(turn)) {
              return yield* busy()
            }
            // WARN(race): A claim left by a dead instance is gone once `resume` finds no stream, so the turn gets one more try.
            return (
              (yield* chatStream.resume(input.chatId)) ??
              (yield* startTurn) ??
              (yield* busy())
            )
          }).pipe(Effect.map(fromAnswer))
        ),
      TranscribeDictation: (input) =>
        Effect.gen(function* transcribeDictation() {
          const { user } = yield* CurrentSession
          const payer = yield* Payer
          const head = new TextDecoder().decode(input.audio.subarray(0, 12))
          if (!(head.startsWith('RIFF') && head.endsWith('WAVE'))) {
            return yield* new BadRequest({
              message: 'The recording is not a WAV file.',
            })
          }
          const audio = new File(
            [new Uint8Array(input.audio)],
            'recording.wav',
            {
              type: 'audio/wav',
            }
          )
          const text = yield* withAbortSignal((signal) =>
            payer.answer(
              { feature: AiFeature.Dictation, userId: user.id },
              ({ key }, telemetry) => {
                const dictation = dictationFor(key)
                return (
                  dictation &&
                  transcribe({ audio, dictation, signal, telemetry })
                )
              }
            )
          ).pipe(
            Effect.catchTag(['ProviderFailure', 'ProviderRefused'], () =>
              Effect.fail(
                new InternalError({ message: 'Dictation failed. Try again.' })
              )
            )
          )
          if (Option.isNone(text)) {
            return yield* new DictationNotSupported()
          }
          return text.value
        }),
      SearchWeb: (input) =>
        Effect.gen(function* searchTheWeb() {
          const { user } = yield* CurrentSession
          const payer = yield* Payer
          if (!(yield* chatSession.owned(input.chatId, user.id))) {
            return yield* new NotFound({ message: 'Chat not found.' })
          }
          const found = yield* withAbortSignal((signal) =>
            payer.answer(
              {
                chatId: input.chatId,
                feature: AiFeature.WebSearch,
                userId: user.id,
              },
              (searcher, telemetry) =>
                searcher.kind === 'endpoint'
                  ? null
                  : searchWeb({
                      key: searcher.key,
                      query: input.query,
                      signal,
                      telemetry,
                    })
            )
          ).pipe(
            Effect.catchTag(['ProviderFailure', 'ProviderRefused'], () =>
              Effect.fail(
                new InternalError({
                  message: 'The web search failed. Try again.',
                })
              )
            )
          )
          if (Option.isNone(found)) {
            return yield* new WebSearchNotSupported()
          }
          return found.value
        }),
    })
  })
)
