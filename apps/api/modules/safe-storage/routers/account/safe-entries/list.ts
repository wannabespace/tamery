import { Effect } from 'effect'

import { authMiddleware, orpc } from '~/orpc'

import { SafeEntries } from '../../../safe-entries'

export const list = orpc.use(authMiddleware).effect(function* listHandler({
  context,
}) {
  return yield* Effect.andThen(SafeEntries, (entries) =>
    entries.list(context.user.id)
  )
})
