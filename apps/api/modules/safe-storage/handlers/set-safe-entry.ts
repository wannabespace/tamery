import { Effect } from 'effect'

import { CurrentSession } from '~/rpc/context'

import { SafeStorageRpcs } from '../rpcs'
import { SafeEntries } from '../safe-entries'

export const setSafeEntryHandler = SafeStorageRpcs.toLayerHandler(
  'SetSafeEntry',
  Effect.gen(function* makeSetSafeEntry() {
    const entries = yield* SafeEntries
    return (input) =>
      Effect.andThen(CurrentSession, ({ user }) =>
        Effect.asVoid(entries.set(user.id, input))
      )
  })
)
