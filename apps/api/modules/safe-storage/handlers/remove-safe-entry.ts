import { Effect } from 'effect'

import { CurrentSession } from '~/rpc/context'

import { SafeStorageRpcs } from '../rpcs'
import { SafeEntries } from '../safe-entries'

export const removeSafeEntryHandler = SafeStorageRpcs.toLayerHandler(
  'RemoveSafeEntry',
  Effect.gen(function* makeRemoveSafeEntry() {
    const entries = yield* SafeEntries
    return ({ name }) =>
      Effect.andThen(CurrentSession, ({ user }) =>
        Effect.asVoid(entries.remove(user.id, name))
      )
  })
)
