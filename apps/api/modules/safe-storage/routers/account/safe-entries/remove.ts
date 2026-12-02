import { Effect } from 'effect'

import { CurrentSession } from '~/rpc/context'

import type { SafeEntriesRemovePayload } from '../../../rpcs'
import { SafeEntries } from '../../../safe-entries'

export const remove = Effect.fn('account.safeEntries.remove')(function* remove(
  input: typeof SafeEntriesRemovePayload.Type
) {
  const { user } = yield* CurrentSession
  const entries = yield* SafeEntries
  yield* entries.remove(user.id, input.name)
})
