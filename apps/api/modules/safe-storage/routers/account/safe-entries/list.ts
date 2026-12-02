import { Effect } from 'effect'

import { CurrentSession } from '~/rpc/context'

import { SafeEntries } from '../../../safe-entries'

export const list = Effect.fn('account.safeEntries.list')(function* list() {
  const { user } = yield* CurrentSession
  const entries = yield* SafeEntries
  return yield* entries.list(user.id)
})
