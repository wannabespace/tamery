import type { AppUIMessage } from '@tamery/ai/message'
import { isLeadTurn, isMcpToolPart } from '@tamery/ai/message'
import { ChatStream } from '@tamery/ai/server/features'
import { ChatRpcs } from '@tamery/api-contract/chat'
import { CurrentSession } from '@tamery/api-contract/context'
import { Conflict, NotFound } from '@tamery/shared/errors/http'
import { Effect, Schedule } from 'effect'

import { McpServers } from '~/modules/mcp-servers'
import { Db } from '~/platform/db'

import { ChatPersist } from '../persist'

const STORED_CALL_TRIES = 40

const STORED_CALL_POLL = '250 millis'

const toolGone = () =>
  new NotFound({
    message:
      'This tool is no longer available. Check the app in Settings → AI.',
  })

// WARN(security): Only a call Tamery's own model made in the latest answer, never an agent's part the window saved or an older turn's call.
const findPendingCall = (messages: AppUIMessage[], toolCallId: string) => {
  const answer = messages.at(-1)
  if (answer?.role !== 'assistant' || !isLeadTurn({ messages })) {
    return null
  }
  return (
    answer.parts
      .filter(isMcpToolPart)
      .find(
        (part) =>
          part.toolCallId === toolCallId && part.state === 'input-available'
      ) ?? null
  )
}

export const callMcpToolHandler = ChatRpcs.toLayerHandler(
  'CallMcpTool',
  Effect.gen(function* makeCallMcpTool() {
    const chatStream = yield* ChatStream
    const db = yield* Db
    const mcpServers = yield* McpServers
    const persist = yield* ChatPersist
    return (input) =>
      Effect.gen(function* callMcpTool() {
        const { user } = yield* CurrentSession
        const chat = yield* db.query.chats.findFirst({
          columns: { parentChatId: true },
          where: { id: { eq: input.chatId }, userId: { eq: user.id } },
        })
        if (!chat || chat.parentChatId) {
          return yield* toolGone()
        }
        // WARN(race): The window can press Run before the server stores the answer that made the call, so wait for it while the turn runs.
        const call = yield* persist
          .loadMessages({ chatId: input.chatId, userId: user.id })
          .pipe(
            Db.orDie,
            Effect.map((messages) =>
              findPendingCall(messages, input.toolCallId)
            ),
            Effect.filterOrFail((found) => found !== null, toolGone),
            Effect.retry({
              schedule: Schedule.spaced(STORED_CALL_POLL),
              times: STORED_CALL_TRIES,
              while: () => chatStream.isRunning(input.chatId),
            })
          )
        const called = yield* mcpServers.call(user.id, {
          args: call.input,
          chatId: input.chatId,
          toolCallId: input.toolCallId,
          toolName: call.toolName,
        })
        if (called.kind === 'missing') {
          return yield* toolGone()
        }
        if (called.kind === 'claimed') {
          return yield* new Conflict({
            message: 'This tool call already ran, here or in another window.',
          })
        }
        return called.result
      }).pipe(Db.orDie)
  })
)
