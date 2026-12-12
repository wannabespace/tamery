import { CurrentSession } from '@tamery/api-contract/context'
import { SafeStorageRpcs } from '@tamery/api-contract/safe-storage'
import { Effect } from 'effect'

import { Db } from '~/platform/db'

import { SafeEntries } from '../safe-entries'

export const removeSafeEntryHandler = SafeStorageRpcs.toLayerHandler(
  'RemoveSafeEntry',
  Effect.gen(function* makeRemoveSafeEntry() {
    const entries = yield* SafeEntries
    return ({ name }) =>
      Effect.andThen(CurrentSession, ({ user }) =>
        Effect.asVoid(entries.remove(user.id, name))
      ).pipe(Db.orDie)
  })
)
