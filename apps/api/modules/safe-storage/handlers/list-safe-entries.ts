import { Effect } from 'effect'

import { CurrentSession } from '~/rpc/context'

import { SafeStorageRpcs } from '../rpcs'
import { SafeEntries } from '../safe-entries'

export const listSafeEntriesHandler = SafeStorageRpcs.toLayerHandler(
  'ListSafeEntries',
  Effect.gen(function* makeListSafeEntries() {
    const entries = yield* SafeEntries
    return () =>
      Effect.andThen(CurrentSession, ({ user }) => entries.list(user.id))
  })
)
