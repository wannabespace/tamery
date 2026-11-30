import { ChatStream } from '@tamery/ai/features'
import {
  AUTO_MODEL,
  chatEffort,
  chatModelPick,
  MODEL_UNAVAILABLE_MESSAGE,
  servesPick,
} from '@tamery/ai/models'
import { Effect, Schema } from 'effect'

import { AiProviders } from '~/modules/billing'
import { aiPermissionsMiddleware, orpc } from '~/orpc'
import { mapTaggedErrors } from '~/orpc/errors'
import { requirePermissionMiddleware } from '~/orpc/permissions'
import { Db } from '~/platform/db'
import { runtime } from '~/runtime'

import { ChatSession } from '../../session'
import { ChatTurn } from '../../turn'

export const attachStream = orpc
  .use(aiPermissionsMiddleware)
  .use(requirePermissionMiddleware('ai.chat.use'))
  .input(
    Schema.Struct({
      chatId: Schema.String.check(Schema.isUUID(7)),
      effort: Schema.optionalKey(chatEffort),
      fast: Schema.optionalKey(Schema.Boolean),
      model: Schema.optionalKey(chatModelPick),
    })
  )
  .errors({ MODEL_UNAVAILABLE: { message: MODEL_UNAVAILABLE_MESSAGE } })
  .handler(async function* attachStream(options) {
    const { context, input } = options
    const stream = await runtime.runPromise(
      mapTaggedErrors(
        Effect.gen(function* attachTurn() {
          const db = yield* Db
          const owned = yield* db.use((query) =>
            query.query.chats.findFirst({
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
          )
          // WARN: A question a leading coding agent took runs on the user's computer: restarting it here would answer it twice and bill the user.
          if (
            !owned ||
            context.aiProviders?.find((provider) =>
              servesPick(provider, input.model ?? AUTO_MODEL)
            )?.kind === 'agent'
          ) {
            return null
          }

          const chatStream = yield* ChatStream
          const active = yield* chatStream.resume(input.chatId)
          if (active) {
            return active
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
            payer,
            settings: input,
            userId: context.user.id,
          })
          return restarted ?? (yield* chatStream.resume(input.chatId))
        }),
        { ...options, kind: 'handler' }
      )
    )
    if (stream) {
      yield* stream
    }
  })
