import { Effect } from 'effect'

import { CurrentSession } from '~/rpc/context'

import { SafeStorageRpcs } from '../rpcs'
import { SafeEntries } from '../safe-entries'

// WARN(security): The only way a value leaves the server: the window asks for it when the user runs a statement naming it, and it never goes back into a message.
export const getSafeEntryValuesHandler = SafeStorageRpcs.toLayerHandler(
  'GetSafeEntryValues',
  Effect.gen(function* makeGetSafeEntryValues() {
    const entries = yield* SafeEntries
    return ({ names }) =>
      Effect.andThen(CurrentSession, ({ user }) =>
        entries
          .values(user.id)
          .pipe(
            Effect.map((saved) =>
              saved.filter(({ name }) => names.includes(name))
            )
          )
      )
  })
)
