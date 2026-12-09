import { Effect, Result } from 'effect'

import { Keychain } from '../storage/keychain'
import { sessionUser } from '../storage/preferences'
import { wipeLocalData } from '../storage/wipe'
import { expireSession, sessionStore } from './session'
import { fetchSessionUser } from './session-api'
import { BEARER_TOKEN_ITEM, bearerToken } from './token'

const RESTORE_FAILED =
  "Tamery couldn't reach your account. Check your connection and try again."

export const restoreSession = Effect.gen(function* restoreSession() {
  const keychain = yield* Keychain
  const token = yield* keychain.get(BEARER_TOKEN_ITEM)

  if (token === null) {
    yield* wipeLocalData
    sessionStore.set({ notice: null, status: 'signedOut' })
    return
  }

  bearerToken.set(token)
  const cached = sessionUser.get()
  if (cached !== null) {
    sessionStore.set({ status: 'signedIn', user: cached })
  }

  const checked = yield* Effect.result(fetchSessionUser(token))
  if (Result.isFailure(checked)) {
    if (cached === null) {
      sessionStore.set({ message: RESTORE_FAILED, status: 'failed' })
    }
  } else if (checked.success === null) {
    expireSession()
  } else {
    sessionUser.set(checked.success)
    sessionStore.set({ status: 'signedIn', user: checked.success })
  }
}).pipe(
  Effect.catchTag('KeychainLocked', (locked) =>
    Effect.sync(() =>
      sessionStore.set({ message: locked.message, status: 'failed' })
    )
  )
)
