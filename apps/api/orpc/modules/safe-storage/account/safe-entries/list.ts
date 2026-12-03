import { Effect } from 'effect'

import { SafeEntries } from '~/modules/safe-storage/safe-entries'
import { authMiddleware, orpc } from '~/orpc'

export const list = orpc.use(authMiddleware).effect(function* listHandler({
  context,
}) {
  return yield* Effect.andThen(SafeEntries, (entries) =>
    entries.list(context.user.id)
  )
})
