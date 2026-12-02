import { Effect } from 'effect'

import { CurrentSession } from '~/rpc/context'

import type { SafeEntriesValuesPayload } from '../../../rpcs'
import { SafeEntries } from '../../../safe-entries'

/** WARN(security): The only way a value leaves the server: the window asks for it when the user runs a statement naming it, and it never goes back into a message. */
export const values = Effect.fn('account.safeEntries.values')(function* values(
  input: typeof SafeEntriesValuesPayload.Type
) {
  const { user } = yield* CurrentSession
  const entries = yield* SafeEntries
  const saved = yield* entries.values(user.id)
  return saved.filter(({ name }) => input.names.includes(name))
})
