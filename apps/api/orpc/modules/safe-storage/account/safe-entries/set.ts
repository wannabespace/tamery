import { SAFE_VALUE_LENGTH } from '@tamery/shared/safe-storage'
import { Effect, Schema } from 'effect'

import { SafeEntries } from '~/modules/safe-storage/safe-entries'
import { authMiddleware, orpc } from '~/orpc'

import { safeEntryName } from './name'

export const set = orpc
  .use(authMiddleware)
  .input(
    Schema.Struct({
      name: safeEntryName,
      value: Schema.String.check(
        Schema.isMinLength(SAFE_VALUE_LENGTH.min),
        Schema.isMaxLength(SAFE_VALUE_LENGTH.max)
      ),
    })
  )
  .effect(function* setHandler({ context, input }) {
    yield* Effect.andThen(SafeEntries, (entries) =>
      entries.set(context.user.id, input)
    )
  })
