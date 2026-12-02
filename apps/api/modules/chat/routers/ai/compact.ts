import { AiFeature } from '@tamery/ai/usage'
import { InternalError } from '@tamery/shared/errors/http'
import { Effect, Option } from 'effect'

import { CurrentSession, Payer } from '~/rpc/context'

import { Attachments } from '../../attachments'
import { ChatCompaction } from '../../compaction'
import { ChatPersist } from '../../persist'
import type { ChatPayload } from '../../rpcs'

export const compact = Effect.fn('ai.compact')(function* compact(
  input: typeof ChatPayload.Type
) {
  const { user } = yield* CurrentSession
  const payer = yield* Payer
  const owner = { chatId: input.chatId, userId: user.id }
  const chatPersist = yield* ChatPersist
  const history = yield* chatPersist.loadMessages(owner)
  if (history.length === 0) {
    return false
  }
  const compaction = yield* ChatCompaction
  const attachments = yield* Attachments
  const sent = yield* attachments.forModel(history)
  const previous = yield* compaction.get(owner)
  const next = yield* payer
    .answer({ ...owner, feature: AiFeature.Chat }, (provider, telemetry) =>
      compaction.compact({
        ...owner,
        history: sent,
        key: provider.key,
        previous,
        signal: null,
        telemetry,
      })
    )
    .pipe(
      Effect.catchTag(['ProviderFailure', 'ProviderRefused'], () =>
        Effect.fail(
          new InternalError({ message: 'Compacting failed. Try again.' })
        )
      )
    )
  return Option.exists(
    next,
    (compacted) =>
      !!compacted && compacted.throughMessageId !== previous?.throughMessageId
  )
})
