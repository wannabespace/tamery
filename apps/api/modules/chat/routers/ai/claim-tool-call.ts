import { ChatStream } from '@tamery/ai/features'
import { waitsForUser } from '@tamery/ai/message'
import { Effect } from 'effect'

import { CurrentSession } from '~/rpc/context'
import { requirePermission } from '~/rpc/permissions'

import { ChatPersist } from '../../persist'
import type { AiClaimToolCallPayload } from '../../rpcs'
import { ChatSession } from '../../session'

export const claimToolCall = Effect.fn('ai.claimToolCall')(
  function* claimToolCall(input: typeof AiClaimToolCallPayload.Type) {
    const { user } = yield* CurrentSession
    yield* requirePermission('ai.chat.use')
    const chatSession = yield* ChatSession
    if (!(yield* chatSession.owned(input.chatId, user.id))) {
      return false
    }
    const persist = yield* ChatPersist
    const stopped =
      waitsForUser(input.toolName) && (yield* persist.isStopped(input.chatId))
    // WARN(race): A window in Auto may not have heard of Stop yet, so after it only the user's Run or answer takes a change or a question, and resumes the turn.
    if (stopped && !input.byUser) {
      return false
    }
    const chatStream = yield* ChatStream
    return yield* chatStream.claimToolCall({ ...input, resumes: stopped })
  }
)
