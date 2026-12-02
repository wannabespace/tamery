import { ChatStream } from '@tamery/ai/features'
import { Effect } from 'effect'

import { CurrentSession } from '~/rpc/context'
import { requirePermission } from '~/rpc/permissions'

import type { ChatPayload } from '../../rpcs'
import { ChatSession } from '../../session'

export const chatRunning = Effect.fn('ai.chatRunning')(function* chatRunning(
  input: typeof ChatPayload.Type
) {
  const { user } = yield* CurrentSession
  yield* requirePermission('ai.chat.use')
  const chatSession = yield* ChatSession
  if (!(yield* chatSession.owned(input.chatId, user.id))) {
    return false
  }
  const chatStream = yield* ChatStream
  return yield* chatStream.isRunning(input.chatId)
})
