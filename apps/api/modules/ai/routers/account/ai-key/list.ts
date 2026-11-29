import { Effect } from 'effect'

import { AiKeys } from '~/modules/billing'
import { authMiddleware, orpc } from '~/orpc'

const VISIBLE_CHARS = 4

export const list = orpc.use(authMiddleware).effect(function* listHandler({
  context,
}) {
  const saved = yield* Effect.andThen(AiKeys, (aiKeys) =>
    aiKeys.list(context.user.id)
  )
  return saved.map(({ enabled, key, provider }) => ({
    enabled,
    end: key.slice(-VISIBLE_CHARS),
    provider,
  }))
})
