import { Effect } from 'effect'

import { CurrentSession } from '~/rpc/context'

import type { SafeEntriesSetPayload } from '../../../rpcs'
import { SafeEntries } from '../../../safe-entries'

export const set = Effect.fn('account.safeEntries.set')(function* set(
  input: typeof SafeEntriesSetPayload.Type
) {
  const { user } = yield* CurrentSession
  const entries = yield* SafeEntries
  yield* entries.set(user.id, input)
})
