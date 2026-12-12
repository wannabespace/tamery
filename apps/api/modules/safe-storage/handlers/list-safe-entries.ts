import { CurrentSession } from '@tamery/api-contract/context'
import { SafeStorageRpcs } from '@tamery/api-contract/safe-storage'
import { Effect } from 'effect'

import { Db } from '~/platform/db'

import { SafeEntries } from '../safe-entries'

export const listSafeEntriesHandler = SafeStorageRpcs.toLayerHandler(
  'ListSafeEntries',
  Effect.gen(function* makeListSafeEntries() {
    const entries = yield* SafeEntries
    return () =>
      Effect.andThen(CurrentSession, ({ user }) => entries.list(user.id)).pipe(
        Db.orDie
      )
  })
)
