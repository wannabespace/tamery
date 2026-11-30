import { ratelimit } from '@orpc/ratelimit'
import { RedisRateLimiter } from '@orpc/ratelimit/redis'
import { judgeStatement as judge } from '@tamery/ai/features'
import type { AppUIMessage } from '@tamery/ai/message'
import { isRelayed, isSqlRun, textFromMessage } from '@tamery/ai/message'
import { AiFeature } from '@tamery/ai/usage'
import { additiveOnly as mongoAdditiveOnly } from '@tamery/mongo/effects'
import { getDialect, isSqlDialect } from '@tamery/shared/enums/connection-type'
import { safeStorage } from '@tamery/shared/safe-storage'
import { additiveOnly, dialects } from '@tamery/sql'
import { Effect, Schema } from 'effect'

import { redis } from '~/lib/redis'
import { isTamery } from '~/modules/billing'
import { aiPermissionsMiddleware, orpc, paidAiMiddleware } from '~/orpc'
import { requirePermissionMiddleware } from '~/orpc/permissions'
import { Db } from '~/platform/db'

import { ChatPersist } from '../../persist'
import { ChatSession } from '../../session'

const REQUEST_LIMIT = 4000
const STORED_CALL_WAIT_MS = 10_000
const STORED_CALL_POLL_MS = 250

const limiter = new RedisRateLimiter(redis, {
  maxRequests: 120,
  prefix: 'ai-judge-statement:',
  window: 60 * 60 * 1000,
})

const pendingExecute = (messages: AppUIMessage[], toolCallId: string) =>
  messages
    .filter(({ role }) => role === 'assistant')
    .flatMap(({ parts }) => parts)
    .flatMap((part) =>
      part.type === 'tool-execute' &&
      part.toolCallId === toolCallId &&
      part.state === 'input-available'
        ? [part]
        : []
    )
    .at(0)

export const judgeStatement = orpc
  .use(aiPermissionsMiddleware)
  .use(requirePermissionMiddleware('ai.chat.use'))
  .use(ratelimit({ key: ({ context }) => context.user.id, limiter }))
  .use(paidAiMiddleware)
  .input(
    Schema.Struct({
      chatId: Schema.String.check(Schema.isUUID(7)),
      toolCallId: Schema.String.check(Schema.isMaxLength(200)),
    })
  )
  .effect(function* judgeStatementHandler({ context, input, signal }) {
    const db = yield* Db
    const chat = yield* db.use((query) =>
      query.query.chats.findFirst({
        columns: { connectionResourceId: true },
        where: { id: { eq: input.chatId }, userId: { eq: context.user.id } },
      })
    )
    if (!chat) {
      return null
    }
    const persist = yield* ChatPersist
    const findStored = persist
      .loadMessages({ chatId: input.chatId, userId: context.user.id })
      .pipe(
        Effect.map((messages) => {
          const call = pendingExecute(messages, input.toolCallId)
          return call ? { call, messages } : null
        })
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
    // WARN: Judge only stored data: the client only names the call.
    const connection = yield* chatSession.connection({
      connectionResourceId: chat.connectionResourceId,
      userId: context.user.id,
    })
    const { statement } = stored.call.input
    // WARN: Auto runs the whole statement, so one longer than the judge reads must wait for Run; one using a safe storage entry always does.
    if (
      stored.call.input.connectionId !== connection.id ||
      statement.length > REQUEST_LIMIT ||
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
    if (!asks || isRelayed(asking)) {
      return null
    }
    const request = [asks, ...answers].join('\n').slice(0, REQUEST_LIMIT)
    const proposal = textFromMessage(
      messages.findLast(
        (message, index) => index < asked && message.role === 'assistant'
      ) ?? { parts: [] }
    ).slice(-REQUEST_LIMIT)
    const dialect = getDialect(connection.type)

    const scope = {
      chatId: input.chatId,
      feature: AiFeature.ApprovalJudge,
      userId: context.user.id,
    }
    const additive = isSqlDialect(dialect)
      ? additiveOnly(statement, dialects[dialect])
      : mongoAdditiveOnly(statement)
    // WARN: Never an endpoint: whether a change runs unreviewed is not left to an arbitrary model.
    return yield* context.payer.answer((provider) =>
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
            telemetry: context.payer.telemetry(
              scope,
              () => !isTamery(provider)
            ),
          })
    )
  })
