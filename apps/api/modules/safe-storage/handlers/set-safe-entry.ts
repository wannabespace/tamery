import { Conflict } from '@tamery/shared/errors/http'
import { Effect } from 'effect'

import { CurrentSession } from '~/rpc/context'

import { SafeStorageRpcs } from '../rpcs'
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
      })
  })
)
