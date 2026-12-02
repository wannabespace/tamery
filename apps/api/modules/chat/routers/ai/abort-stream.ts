import { ChatStream } from '@tamery/ai/features'
import { Effect } from 'effect'

import { CurrentSession } from '~/rpc/context'
import { requirePermission } from '~/rpc/permissions'

import { ChatPersist } from '../../persist'
import type { ChatPayload } from '../../rpcs'
import { ChatSession } from '../../session'

export const abortStream = Effect.fn('ai.abortStream')(function* abortStream(
  input: typeof ChatPayload.Type
) {
  const { user } = yield* CurrentSession
  yield* requirePermission('ai.chat.use')
  const chatSession = yield* ChatSession
  if (!(yield* chatSession.owned(input.chatId, user.id))) {
    return
  }

  const persist = yield* ChatPersist
  const chatStream = yield* ChatStream
  // WARN(race): Flag first: the stopped answer's `onFinish` reads the flag to skip its paid suggestion.
  yield* persist.markStopped({ chatId: input.chatId, userId: user.id })
  yield* chatStream.stop(input.chatId)
})
