import { ORPCError } from '@orpc/server'
import {
  afterCompaction,
  chatStream,
  needsCompaction,
  pickChatModel,
} from '@tamery/ai/features'
import type { ChatEffort, ChatModelPick } from '@tamery/ai/models'
import {
  AUTO_MODEL,
  MODEL_UNAVAILABLE_MESSAGE,
  resolveCompactAt,
} from '@tamery/ai/models'
import { AiFeature } from '@tamery/ai/usage'
import { runInBackground } from '@tamery/shared/background'
import { isToolUIPart } from 'ai'
import { Effect } from 'effect'

import { Credits, PAID_CALLS_BUSY_MESSAGE } from '~/modules/billing'
import type { AiPayer } from '~/modules/billing/ai-key'
import { runtime } from '~/runtime'

import { attachments } from './attachments'
import { chatCompaction } from './compaction'
import { chatPersist } from './persist'
import type { chatSession } from './session'
import { persistChatSuggestion } from './suggestion'
import { persistChatTitle } from './title'

const compactFor = async ({
  compactAt,
  ...data
}: Omit<Parameters<typeof chatCompaction.compact>[0], 'previous'> & {
  compactAt: number
}) => {
  const stored = await chatCompaction.get(data)
  return data.history.at(-1)?.role === 'user' &&
    needsCompaction(afterCompaction(data.history, stored), compactAt)
    ? chatCompaction.compact({ ...data, previous: stored })
    : stored
}

// WARN: Claims the chat first, so a request that loses the race writes and pays for nothing.
export const startChatTurn = async (data: {
  chat: Awaited<ReturnType<typeof chatSession.ensureChat>>
  chatId: string
  payer: AiPayer
  persistTurn?: () => Promise<unknown>
  settings: {
    effort?: ChatEffort
    fast?: boolean
    model?: ChatModelPick
  }
  userId: string
}) => {
  const turn = await chatStream.begin(data.chatId)
  if (!turn) {
    return null
  }
  const owner = { chatId: data.chatId, userId: data.userId }
  const paidByTamery = data.payer.keys.length === 0
  const end = async () => {
    if (paidByTamery) {
      await runtime.runPromise(
        Effect.andThen(Credits, (credits) =>
          credits.release(data.userId, turn.id)
        )
      )
    }
  }
  let asked: string | undefined
  const endStopped = async () => {
    await turn.release()
    await end()
    await chatPersist.markStopped({ ...owner, messageId: asked })
    return null
  }
  try {
    if (
      paidByTamery &&
      !(await runtime.runPromise(
        Effect.andThen(Credits, (credits) => credits.hold(data.userId, turn.id))
      ))
    ) {
      throw new ORPCError('TOO_MANY_REQUESTS', {
        message: PAID_CALLS_BUSY_MESSAGE,
      })
    }
    await data.persistTurn?.()
    const history = await chatPersist.loadMessages(owner)
    const last = history.at(-1)
    if (
      !data.persistTurn &&
      (last?.role !== 'user' || last.metadata?.stopped)
    ) {
      await turn.release()
      await end()
      return null
    }
    asked = history.findLast((message) => message.role === 'user')?.id
    if (await turn.stopped()) {
      return await endStopped()
    }

    if (!data.chat.title) {
      runInBackground(
        persistChatTitle({ ...owner, messages: history, payer: data.payer })
      )
    }

    const scope = { ...owner, feature: AiFeature.Chat }
    const pick = await pickChatModel({
      effort: data.settings.effort,
      keys: data.payer.keys,
      messages: history,
      model: data.settings.model ?? AUTO_MODEL,
      onJevUsage: data.payer.recordJev(scope),
    })
    if (!pick) {
      throw new ORPCError('MODEL_UNAVAILABLE', {
        message: MODEL_UNAVAILABLE_MESSAGE,
      })
    }
    if (await turn.stopped()) {
      return await endStopped()
    }
    const telemetry = data.payer.telemetry(scope)
    const sent = await attachments.forModel(history)
    const compaction = await compactFor({
      ...owner,
      compactAt: resolveCompactAt(pick.model, data.chat.compactAt),
      history: sent,
      key: data.payer.key,
      telemetry,
    })

    const stream = await turn.start({
      ...pick,
      connection: data.chat.connection,
      fast: data.settings.fast,
      isSubagent: data.chat.isSubagent,
      messages: afterCompaction(sent, compaction),
      onFinish: async (message) => {
        try {
          await chatPersist.persistMessage({ ...owner, message })
        } finally {
          await end()
        }
        const lastPart = message.parts.at(-1)
        const isAnswered = !(lastPart && isToolUIPart(lastPart))
        if (!data.chat.isSubagent && !message.metadata?.stopped && isAnswered) {
          runInBackground(
            persistChatSuggestion({
              ...owner,
              history,
              message,
              payer: data.payer,
            })
          )
        }
      },
      summary: compaction?.summary,
      telemetry,
    })
    return stream ?? (await endStopped())
  } catch (error) {
    await turn.release()
    await end()
    throw error
  }
}
