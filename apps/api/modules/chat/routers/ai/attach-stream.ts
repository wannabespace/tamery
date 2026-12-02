import { ChatStream } from '@tamery/ai/features'
import { chatEffort } from '@tamery/ai/models'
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
    })
  )
  .errors({ [ModelUnavailable.code]: ModelUnavailable })
  .handler(async function* attachStream({ context, input }) {
    const stream = await runtime.runPromise(
      Effect.gen(function* attachTurn() {
        const db = yield* Db
        const owned = yield* db.query.chats.findFirst({
          columns: {
            compactAt: true,
            connectionResourceId: true,
            parentChatId: true,
            title: true,
          },
          where: {
            id: { eq: input.chatId },
            userId: { eq: context.user.id },
          },
        })
        if (!owned) {
          return null
        }

        const chatStream = yield* ChatStream
        const active = yield* chatStream.resume(input.chatId)
        if (active) {
          return active
        }

        // WARN(contract): A question a coding agent took (`saveAgentTurn` names it on the question) runs on the user's computer: restarting it here would answer twice and bill the user.
        const last = yield* db.query.chatsMessages.findFirst({
          columns: { metadata: true },
          orderBy: { createdAt: 'desc', id: 'desc' },
          where: { chatId: { eq: input.chatId } },
        })
        if (last?.metadata?.provider?.kind === 'agent') {
          return null
        }

        const aiProviders = yield* AiProviders
        const payer = yield* aiProviders.payFor(context)
        if (!payer) {
          return null
        }

        const session = yield* ChatSession
        const chatTurn = yield* ChatTurn
        const restarted = yield* chatTurn.start({
          chat: {
            compactAt: owned.compactAt ?? context.user.chatCompactAt ?? null,
            connection: yield* session.connection({
              connectionResourceId: owned.connectionResourceId,
              userId: context.user.id,
            }),
            isSubagent: !!owned.parentChatId,
            title: owned.title,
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
