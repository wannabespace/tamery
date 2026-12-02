import { judgeStatement as judge } from '@tamery/ai/features'
import { CHAT_LIMITS } from '@tamery/ai/limits'
import type { AppUIMessage } from '@tamery/ai/message'
import { isRelayed, isSqlRun, textFromMessage } from '@tamery/ai/message'
import { AiFeature } from '@tamery/ai/usage'
import { additiveOnly as mongoAdditiveOnly } from '@tamery/mongo/effects'
import { getDialect, isSqlDialect } from '@tamery/shared/enums/connection-type'
import { safeStorage } from '@tamery/shared/safe-storage'
import { additiveOnly, dialects } from '@tamery/sql'
import { Effect, Option, Schema } from 'effect'

import {
  aiPermissionsMiddleware,
  orpc,
  paidAiMiddleware,
  rateLimitMiddleware,
} from '~/orpc'
import { requirePermissionMiddleware } from '~/orpc/permissions'
import { Db } from '~/platform/db'

import { ChatPersist } from '../../persist'
import { ChatSession } from '../../session'

const STORED_CALL_WAIT_MS = 10_000
const STORED_CALL_POLL_MS = 250

// WARN(security): The request is read only up to the call's own answer: a later user message never approves an older pending call.
const pendingExecute = (messages: AppUIMessage[], toolCallId: string) => {
  for (const [index, message] of messages.entries()) {
    const [call] =
      message.role === 'assistant'
        ? message.parts.flatMap((part) =>
            part.type === 'tool-execute' &&
            part.toolCallId === toolCallId &&
            part.state === 'input-available'
              ? [part]
              : []
          )
        : []
    if (call) {
      return { call, messages: messages.slice(0, index + 1) }
    }
  }
  return null
}

export const judgeStatement = orpc
  .use(aiPermissionsMiddleware)
  .use(requirePermissionMiddleware('ai.chat.use'))
  .use(
    rateLimitMiddleware({
      key: (context) => context.user.id,
      limit: 120,
      prefix: 'ai-judge-statement:',
      window: '1 hour',
    })
  )
  .use(paidAiMiddleware)
  .input(
    Schema.Struct({
      chatId: Schema.String.check(Schema.isUUID(7)),
      toolCallId: Schema.String.check(Schema.isMaxLength(200)),
    })
  )
  .effect(function* judgeStatementHandler({ context, input, signal }) {
    const db = yield* Db
    const chat = yield* db.query.chats.findFirst({
      columns: { connectionResourceId: true, parentChatId: true },
      where: { id: { eq: input.chatId }, userId: { eq: context.user.id } },
    })
    if (!chat) {
      return null
    }
    const persist = yield* ChatPersist
    const findStored = persist
      .loadMessages({ chatId: input.chatId, userId: context.user.id })
      .pipe(
        Effect.map((messages) => pendingExecute(messages, input.toolCallId))
      )
    const deadline = Date.now() + STORED_CALL_WAIT_MS
    let stored = yield* findStored
    while (!stored && Date.now() <= deadline) {
      yield* Effect.sleep(STORED_CALL_POLL_MS)
      stored = yield* findStored
    }
    if (!stored) {
      return null
    }
    const chatSession = yield* ChatSession
    // WARN(security): Judge only stored data: the client only names the call.
    const connection = yield* chatSession.connection({
      connectionResourceId: chat.connectionResourceId,
      userId: context.user.id,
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
    const request = [asks, ...answers].join('\n').slice(0, CHAT_LIMITS.excerpt)
    const proposal = textFromMessage(
      messages.findLast(
        (message, index) => index < asked && message.role === 'assistant'
      ) ?? { parts: [] }
    ).slice(-CHAT_LIMITS.excerpt)
    const dialect = getDialect(connection.type)

    const scope = {
      chatId: input.chatId,
      feature: AiFeature.ApprovalJudge,
      userId: context.user.id,
    }
    const additive = isSqlDialect(dialect)
      ? additiveOnly(statement, dialects[dialect])
      : mongoAdditiveOnly(statement)
    // WARN(security): Never an endpoint: whether a change runs unreviewed is not left to an arbitrary model.
    const judged = yield* context.payer.answer(scope, (provider, telemetry) =>
      provider.kind === 'endpoint'
        ? null
        : judge({
            additive,
            dialect,
            key: provider.key,
            onJevUsage: context.payer.recordJev(scope, provider),
            proposal,
            request,
            signal,
            statement,
            telemetry,
          })
    )
    return Option.getOrNull(judged)
  })
