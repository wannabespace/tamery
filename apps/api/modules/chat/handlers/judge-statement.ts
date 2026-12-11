import { CHAT_LIMITS } from '@tamery/ai/limits'
import type { AppUIMessage } from '@tamery/ai/message'
import { isRelayed, isSqlRun, textFromMessage } from '@tamery/ai/message'
import { ChatStream, judgeStatement } from '@tamery/ai/server/features'
import { AiFeature } from '@tamery/ai/usage'
import { ChatRpcs } from '@tamery/api-contract/chat'
import { CurrentSession } from '@tamery/api-contract/context'
import { additiveOnly as mongoAdditiveOnly } from '@tamery/mongo/effects'
import { safeStorage } from '@tamery/shared/ai/safe-storage'
import { getDialect, isSqlDialect } from '@tamery/shared/enums/connection-type'
import { additiveOnly, dialects } from '@tamery/sql'
import { Effect, Option, Schedule } from 'effect'

import { AiProviders } from '~/modules/billing'
import { withAbortSignal } from '~/platform/abort-signal'

import { payForChat } from '../payer'
import { ChatPersist } from '../persist'
import { ChatSession } from '../session'

const judgedCallPoll = Schedule.spaced(250).pipe(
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

export const judgeStatementHandler = ChatRpcs.toLayerHandler(
  'JudgeStatement',
  Effect.gen(function* makeJudgeStatement() {
    const aiProviders = yield* AiProviders
    const chatSession = yield* ChatSession
    const chatStream = yield* ChatStream
    const persist = yield* ChatPersist
    return (input) =>
      Effect.gen(function* judgeChatStatement() {
        const { user } = yield* CurrentSession
        const payer = yield* payForChat(aiProviders, input.providerId)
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
        ).pipe(
          Effect.catchTag(
            ['ProviderFailure', 'ProviderRefused'],
            () => Effect.succeedNone
          )
        )
        return Option.getOrNull(judged)
      })
  })
)
