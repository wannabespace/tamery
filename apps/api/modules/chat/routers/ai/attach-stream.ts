import { ChatStream } from '@tamery/ai/features'
import { Effect, Stream } from 'effect'

import { AiProviders } from '~/modules/billing'
import { Db } from '~/platform/db'
import { AiAccess, CurrentSession } from '~/rpc/context'

import type { AiAttachStreamPayload } from '../../rpcs'
import { ChatSession } from '../../session'
import { ChatTurn } from '../../turn'
import { getUnpaidError } from './unpaid-error'

export const attachStream = (input: typeof AiAttachStreamPayload.Type) =>
  Stream.unwrap(
    Effect.gen(function* attachTurn() {
      const { user } = yield* CurrentSession
      const chatSession = yield* ChatSession
      const owned = yield* chatSession.owned(input.chatId, user.id)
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

      const access = yield* AiAccess
      const aiProviders = yield* AiProviders
      const payer = yield* aiProviders.payFor(
        { ...access, user },
        input.providerId
      )
      if (!payer) {
        return yield* Effect.fail(getUnpaidError(access, input.providerId))
      }

      const chat = yield* chatSession.ensureChat({
        chatId: input.chatId,
        connectionResourceId: owned.connectionResourceId,
        userId: user.id,
      })
      const chatTurn = yield* ChatTurn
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
    }).pipe(
      Effect.map((answer) =>
        answer
          ? Stream.fromReadableStream({
              evaluate: () => answer,
              onError: (cause) => cause,
            }).pipe(Stream.orDie)
          : Stream.empty
      )
    )
  )
