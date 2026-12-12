import { CurrentSession } from '@tamery/api-contract/context'
import { SafeStorageRpcs } from '@tamery/api-contract/safe-storage'
import { Conflict } from '@tamery/shared/errors/http'
import { Effect } from 'effect'

import { Db } from '~/platform/db'

import { SafeEntries } from '../safe-entries'

export const setSafeEntryHandler = SafeStorageRpcs.toLayerHandler(
  'SetSafeEntry',
  Effect.gen(function* makeSetSafeEntry() {
    const entries = yield* SafeEntries
    return ({ replace, ...entry }) =>
      Effect.gen(function* setEntry() {
        const { user } = yield* CurrentSession
        if (replace !== false) {
          return yield* Effect.asVoid(entries.set(user.id, entry))
        }
        if (!(yield* entries.add(user.id, entry))) {
          return yield* new Conflict({
            message:
              'An entry already has this name. To change its value, use Replace value in its menu.',
          })
        }
      }).pipe(Db.orDie)
  })
)
