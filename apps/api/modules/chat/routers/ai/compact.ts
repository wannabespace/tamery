import { AiFeature } from '@tamery/ai/usage'
import { Effect, Schema } from 'effect'

import { aiPermissionsMiddleware, orpc, paidAiMiddleware } from '~/orpc'
import { requirePermissionMiddleware } from '~/orpc/permissions'

import { Attachments } from '../../attachments'
import { ChatCompaction } from '../../compaction'
import { ChatPersist } from '../../persist'

export const compact = orpc
  .use(aiPermissionsMiddleware)
  .use(requirePermissionMiddleware('ai.chat.use'))
  .use(paidAiMiddleware)
  .input(Schema.Struct({ chatId: Schema.String.check(Schema.isUUID(7)) }))
  .effect(function* compactHandler({ context, input }) {
    const owner = { chatId: input.chatId, userId: context.user.id }
    const chatPersist = yield* ChatPersist
    const history = yield* chatPersist.loadMessages(owner)
    if (history.length === 0) {
      return
    }
    const compaction = yield* ChatCompaction
    const attachments = yield* Attachments
    const sent = yield* attachments.forModel(history)
    const previous = yield* compaction.get(owner)
    yield* context.payer
      .answer({ ...owner, feature: AiFeature.Chat }, (provider, telemetry) =>
        compaction.compact({
          ...owner,
          history: sent,
          key: provider.key,
          previous,
          telemetry,
        })
      )
      .pipe(
        Effect.catchTag(
          ['ProviderFailure', 'ProviderRefused'],
          () => Effect.void
        )
      )
  })
