import { Effect } from 'effect'

import { CurrentSession } from '~/rpc/context'

import { SafeStorageRpcs } from './rpcs'
import { SafeEntries } from './safe-entries'

export const safeStorageHandlers = SafeStorageRpcs.toLayer(
  Effect.gen(function* makeSafeStorageHandlers() {
    const entries = yield* SafeEntries

    return SafeStorageRpcs.of({
      ListSafeEntries: () =>
        Effect.andThen(CurrentSession, ({ user }) => entries.list(user.id)),
      RemoveSafeEntry: ({ name }) =>
        Effect.andThen(CurrentSession, ({ user }) =>
          Effect.asVoid(entries.remove(user.id, name))
        ),
      SetSafeEntry: (input) =>
        Effect.andThen(CurrentSession, ({ user }) =>
          Effect.asVoid(entries.set(user.id, input))
        ),
      // WARN(security): The only way a value leaves the server: the window asks for it when the user runs a statement naming it, and it never goes back into a message.
      GetSafeEntryValues: ({ names }) =>
        Effect.andThen(CurrentSession, ({ user }) =>
          entries
            .values(user.id)
            .pipe(
              Effect.map((saved) =>
                saved.filter(({ name }) => names.includes(name))
              )
            )
        ),
    })
  })
)
