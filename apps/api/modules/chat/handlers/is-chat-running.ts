import { ChatStream } from '@tamery/ai/server/features'
import { ChatRpcs } from '@tamery/api-contract/chat'
import { CurrentSession } from '@tamery/api-contract/context'
import { Effect } from 'effect'

import { Db } from '~/platform/db'
import { requirePermission } from '~/rpc/permissions'

import { ChatSession } from '../session'

export const isChatRunningHandler = ChatRpcs.toLayerHandler(
  'IsChatRunning',
  Effect.gen(function* makeIsChatRunning() {
    const chatSession = yield* ChatSession
    const chatStream = yield* ChatStream
    return ({ chatId }) =>
      Effect.gen(function* isChatRunning() {
        const { user } = yield* CurrentSession
        yield* requirePermission('ai.chat.use')
        if (!(yield* chatSession.owned(chatId, user.id))) {
          return false
        }
        return yield* chatStream.isRunning(chatId)
      }).pipe(Db.orDie)
  })
)
