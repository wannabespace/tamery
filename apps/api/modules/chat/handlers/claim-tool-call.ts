import { ChatStream } from '@tamery/ai/features'
import { waitsForUser } from '@tamery/ai/message'
import { Effect } from 'effect'

import { CurrentSession } from '~/rpc/context'
import { requirePermission } from '~/rpc/permissions'

import { ChatPersist } from '../persist'
import { ChatRpcs } from '../rpcs'
import { ChatSession } from '../session'

export const claimToolCallHandler = ChatRpcs.toLayerHandler(
  'ClaimToolCall',
  Effect.gen(function* makeClaimToolCall() {
    const chatSession = yield* ChatSession
    const chatStream = yield* ChatStream
    const persist = yield* ChatPersist
    return (input) =>
      Effect.gen(function* claimToolCall() {
        const { user } = yield* CurrentSession
        yield* requirePermission('ai.chat.use')
        if (!(yield* chatSession.owned(input.chatId, user.id))) {
          return false
        }
        const stopped =
          waitsForUser(input.toolName) &&
          (yield* persist.isStopped(input.chatId))
        // WARN(race): A window in Auto may not have heard of Stop yet, so after it only the user's Run or answer takes a change or a question, and resumes the turn.
        if (stopped && !input.byUser) {
          return false
        }
        return yield* chatStream.claimToolCall({ ...input, resumes: stopped })
      })
  })
)
