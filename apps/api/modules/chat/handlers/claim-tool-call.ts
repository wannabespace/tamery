import { isFolderTool } from '@tamery/ai/folder-tools'
import { waitsForUser } from '@tamery/ai/message'
import { ChatStream } from '@tamery/ai/server/features'
import { ChatRpcs } from '@tamery/api-contract/chat'
import { CurrentSession } from '@tamery/api-contract/context'
import { Effect } from 'effect'

import { Db } from '~/platform/db'
import { requirePermission } from '~/rpc/permissions'

import { ChatPersist } from '../persist'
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
        if (
          (isFolderTool(input.toolName) && !input.files) ||
          (input.toolName === 'run_command' && !input.commands) ||
          !(yield* chatSession.owned(input.chatId, user.id))
        ) {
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
      }).pipe(Db.orDie)
  })
)
