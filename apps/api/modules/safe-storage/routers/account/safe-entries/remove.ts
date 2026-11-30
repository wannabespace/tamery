import { Effect, Schema } from 'effect'

import { authMiddleware, orpc } from '~/orpc'

import { SafeEntries } from '../../../safe-entries'
import { safeEntryName } from './name'

export const remove = orpc
  .use(authMiddleware)
  .input(Schema.Struct({ name: safeEntryName }))
  .effect(function* removeHandler({ context, input }) {
    yield* Effect.andThen(SafeEntries, (entries) =>
      entries.remove(context.user.id, input.name)
    )
  })
