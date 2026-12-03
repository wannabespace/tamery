import { ChatStream } from '@tamery/ai/features'
import { Effect } from 'effect'

import { CurrentSession } from '~/rpc/context'
import { requirePermission } from '~/rpc/permissions'

import { ChatRpcs } from '../rpcs'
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
      })
  })
)
