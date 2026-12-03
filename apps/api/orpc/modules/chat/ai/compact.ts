import { AiFeature } from '@tamery/ai/usage'
import { Effect, Option, Schema } from 'effect'

import { Attachments } from '~/modules/chat/attachments'
import { ChatCompaction } from '~/modules/chat/compaction'
import { ChatPersist } from '~/modules/chat/persist'
import { aiPermissionsMiddleware, orpc, paidAiMiddleware } from '~/orpc'
import { requirePermissionMiddleware } from '~/orpc/permissions'

export const compact = orpc
  .use(aiPermissionsMiddleware)
  .use(requirePermissionMiddleware('ai.chat.use'))
  .use(paidAiMiddleware)
  .input(Schema.Struct({ chatId: Schema.String.check(Schema.isUUID(7)) }))
  .errors({
    INTERNAL_SERVER_ERROR: { message: 'Compacting failed. Try again.' },
  })
  .effect(function* compactHandler({ context, errors, input }) {
    const owner = { chatId: input.chatId, userId: context.user.id }
    const chatPersist = yield* ChatPersist
    const history = yield* chatPersist.loadMessages(owner)
    if (history.length === 0) {
      return false
    }
    const compaction = yield* ChatCompaction
    const attachments = yield* Attachments
    const sent = yield* attachments.forModel(history)
    const previous = yield* compaction.get(owner)
    const next = yield* context.payer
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
          Effect.fail(errors.INTERNAL_SERVER_ERROR())
        )
      )
    return Option.exists(
      next,
      (compacted) =>
        !!compacted && compacted.throughMessageId !== previous?.throughMessageId
    )
  })
