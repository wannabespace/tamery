import { ChatStream } from '@tamery/ai/server/features'
import { ChatRpcs } from '@tamery/api-contract/chat'
import { CurrentSession } from '@tamery/api-contract/context'
import { Effect } from 'effect'

import { Db } from '~/platform/db'
import { requirePermission } from '~/rpc/permissions'

import { ChatPersist } from '../persist'
import { ChatSession } from '../session'

export const abortChatStreamHandler = ChatRpcs.toLayerHandler(
  'AbortChatStream',
  Effect.gen(function* makeAbortChatStream() {
    const chatSession = yield* ChatSession
    const chatStream = yield* ChatStream
    const persist = yield* ChatPersist
    return ({ chatId }) =>
      Effect.gen(function* abortChatStream() {
        const { user } = yield* CurrentSession
        yield* requirePermission('ai.chat.use')
        if (!(yield* chatSession.owned(chatId, user.id))) {
          return
        }
        // WARN(race): Flag first: the stopped answer's `onFinish` reads the flag to skip its paid suggestion.
        yield* persist.markStopped({ chatId, userId: user.id })
        yield* chatStream.stop(chatId)
      }).pipe(Db.orDie)
  })
)
