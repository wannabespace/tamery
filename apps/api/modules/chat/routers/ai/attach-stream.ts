import { ChatStream } from '@tamery/ai/features'
import { chatEffort } from '@tamery/ai/models'
import { AiBudgetSpent, NoAiProvider } from '@tamery/shared/errors/billing'
import { ModelUnavailable } from '@tamery/shared/errors/chat'
import { Effect, Schema } from 'effect'

import { AiProviders } from '~/modules/billing'
import { aiPermissionsMiddleware, orpc } from '~/orpc'
import { requirePermissionMiddleware } from '~/orpc/permissions'
import { Db } from '~/platform/db'
import { runtime } from '~/runtime'

import { ChatSession } from '../../session'
import { ChatTurn } from '../../turn'
import { localTools } from './local-tools'
import { getUnpaidError } from './unpaid-error'

export const attachStream = orpc
  .use(aiPermissionsMiddleware)
  .use(requirePermissionMiddleware('ai.chat.use'))
  .input(
    Schema.Struct({
      chatId: Schema.String.check(Schema.isUUID(7)),
      effort: Schema.optionalKey(chatEffort),
      fast: Schema.optionalKey(Schema.Boolean),
      localTools,
      model: Schema.optionalKey(Schema.String),
      providerId: Schema.optionalKey(Schema.String.check(Schema.isUUID(7))),
    })
  )
  .errors({
    [AiBudgetSpent.code]: AiBudgetSpent,
    [ModelUnavailable.code]: ModelUnavailable,
    [NoAiProvider.code]: NoAiProvider,
  })
  .handler(async function* attachStream({ context, input }) {
    const stream = await runtime.runPromise(
      Effect.gen(function* attachTurn() {
        const chatSession = yield* ChatSession
        const owned = yield* chatSession.owned(input.chatId, context.user.id)
        if (!owned) {
          return null
        }

        const chatStream = yield* ChatStream
        const active = yield* chatStream.resume(input.chatId)
        if (active) {
          return active
        }

        const db = yield* Db
        const last = yield* db.query.chatsMessages.findFirst({
          columns: { metadata: true, role: true },
          orderBy: { createdAt: 'desc', id: 'desc' },
          where: { chatId: { eq: input.chatId } },
        })
        // WARN(contract): A question a coding agent took (`saveAgentTurn` names it on the question) runs on the user's computer: restarting it here would answer twice and bill the user.
        if (
          last?.role !== 'user' ||
          last.metadata?.stopped ||
          last.metadata?.provider?.kind === 'agent'
        ) {
          return null
        }

        const aiProviders = yield* AiProviders
        const payer = yield* aiProviders.payFor(context, input.providerId)
        if (!payer) {
          return yield* Effect.fail(getUnpaidError(context, input.providerId))
        }

        const chat = yield* chatSession.ensureChat({
          chatId: input.chatId,
          connectionResourceId: owned.connectionResourceId,
          userId: context.user.id,
        })
        const chatTurn = yield* ChatTurn
        const restarted = yield* chatTurn.start({
          chat: {
            ...chat,
            compactAt: chat.compactAt ?? context.user.chatCompactAt ?? null,
          },
          chatId: input.chatId,
          localTools: input.localTools,
          payer,
          settings: input,
          userId: context.user.id,
        })
        return restarted ?? (yield* chatStream.resume(input.chatId))
      })
    )
    if (stream) {
      yield* stream
    }
  })
