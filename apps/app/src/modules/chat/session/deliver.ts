import type { Chat } from '@ai-sdk/react'
import type { AppUIMessage } from '@tamery/ai/message'
import { Effect } from 'effect'
import { SecureRandom } from 'effect/crypto'

import { getStatement, runSql } from '../composer/sql-run'
import type { QueuedMessage } from '../stores'
import { setSkippedRun } from '../stores'
import { chatToolRuns } from '../tools/chat-tools'
import { messageParts } from './message-parts'

export const deliverMessage = Effect.fn(function* deliverMessage(
  chat: {
    chatId: string
    connectionResourceId: string
    send: Chat<AppUIMessage>['sendMessage']
  },
  { files, mentions, skipped, text }: Omit<QueuedMessage, 'id'>
) {
  const { chatId, connectionResourceId } = chat
  const statement = getStatement(text)
  if (skipped) {
    setSkippedRun(skipped.toolCallId, 'running')
  }
  const parts = statement
    ? [
        yield* runSql({
          connectionResourceId,
          signal: chatToolRuns.signal(chatId),
          skipped,
          statement,
        }).pipe(
          Effect.ensuring(
            Effect.sync(
              () => skipped && setSkippedRun(skipped.toolCallId, null)
            )
          )
        ),
      ]
    : yield* messageParts(text, mentions, files)
  yield* Effect.promise(() =>
    chat.send({ id: SecureRandom.uuidV7Unsafe(), parts, role: 'user' })
  )
})
