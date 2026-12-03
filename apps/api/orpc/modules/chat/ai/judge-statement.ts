import { ChatStream, judgeStatement as judge } from '@tamery/ai/features'
import { CHAT_LIMITS } from '@tamery/ai/limits'
import type { AppUIMessage } from '@tamery/ai/message'
import { isRelayed, isSqlRun, textFromMessage } from '@tamery/ai/message'
import { AiFeature } from '@tamery/ai/usage'
import { additiveOnly as mongoAdditiveOnly } from '@tamery/mongo/effects'
import { getDialect, isSqlDialect } from '@tamery/shared/enums/connection-type'
import { safeStorage } from '@tamery/shared/safe-storage'
import { additiveOnly, dialects } from '@tamery/sql'
import { Effect, Option, Schedule, Schema } from 'effect'

import { ChatPersist } from '~/modules/chat/persist'
import { ChatSession } from '~/modules/chat/session'
import {
  aiPermissionsMiddleware,
  orpc,
  paidAiMiddleware,
  rateLimitMiddleware,
} from '~/orpc'
import { requirePermissionMiddleware } from '~/orpc/permissions'

const storedCallPoll = Schedule.spaced(250).pipe(
  Schedule.upTo({ duration: 10_000 })
)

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
    const chatSession = yield* ChatSession
    const chat = yield* chatSession.owned(input.chatId, context.user.id)
    if (!chat) {
      return null
    }
    const chatStream = yield* ChatStream
    // WARN(race): The window asks while the step still streams: `onEnd` stores the call before the stream gives the chat back.
    yield* chatStream
      .isRunning(input.chatId)
      .pipe(Effect.repeat({ schedule: storedCallPoll, while: Boolean }))
    const persist = yield* ChatPersist
    const stored = pendingExecute(
      yield* persist.loadMessages({
        chatId: input.chatId,
        userId: context.user.id,
      }),
      input.toolCallId
    )
    if (!stored) {
      return null
    }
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
