import { ChatStream } from '@tamery/ai/server/features'
import { ChatRpcs } from '@tamery/api-contract/chat'
import { AiAccess, CurrentSession } from '@tamery/api-contract/context'
import { Effect, Stream } from 'effect'

import { AiProviders } from '~/modules/billing'
import { Db } from '~/platform/db'

import { getUnpaidError, fromAnswer } from '../answer'
import { ChatSession } from '../session'
import { ChatTurn } from '../turn'

export const attachChatStreamHandler = ChatRpcs.toLayerHandler(
  'AttachChatStream',
  Effect.gen(function* makeAttachChatStream() {
    const aiProviders = yield* AiProviders
    const chatSession = yield* ChatSession
    const chatStream = yield* ChatStream
    const chatTurn = yield* ChatTurn
    const db = yield* Db
    return (input) =>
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
              compactPercent:
                chat.compactPercent ?? user.chatCompactPercent ?? null,
            },
            chatId: input.chatId,
            commandShell: input.commandShell,
            hasFolder: input.hasFolder,
            localTools: input.localTools,
            payer,
            settings: input,
            userId: user.id,
          })
          return restarted ?? (yield* chatStream.resume(input.chatId))
        }).pipe(Effect.map(fromAnswer))
      ).pipe(Db.orDieStream)
  })
)
