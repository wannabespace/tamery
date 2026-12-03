import { Effect, Schema } from 'effect'

import { SafeEntries } from '~/modules/safe-storage/safe-entries'
import { authMiddleware, orpc } from '~/orpc'

import { safeEntryName } from './name'

/** WARN(security): The only way a value leaves the server: the window asks for it when the user runs a statement naming it, and it never goes back into a message. */
export const values = orpc
  .use(authMiddleware)
  .input(Schema.Struct({ names: Schema.Array(safeEntryName) }))
  .effect(function* valuesHandler({ context, input }) {
    const saved = yield* Effect.andThen(SafeEntries, (entries) =>
      entries.values(context.user.id)
    )
    return saved.filter(({ name }) => input.names.includes(name))
  })
