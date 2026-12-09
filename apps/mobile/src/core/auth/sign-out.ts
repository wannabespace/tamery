import { Effect } from 'effect'

import { posthog } from '../analytics/posthog'
import { cleanCollections } from '../collections'
import { Engine } from '../engine'
import { queryClient } from '../query-client'
import { Keychain } from '../storage/keychain'
import { activeWorkspaceId, sessionUser } from '../storage/preferences'
import { wipeLocalData } from '../storage/wipe'
import { sessionStore } from './session'
import { requestSignOut } from './session-api'
import { BEARER_TOKEN_ITEM, bearerToken } from './token'

export const signOut = Effect.fn(function* signOut(
  notice: string | null = null
) {
  const keychain = yield* Keychain
  const token = bearerToken.get()

  yield* keychain.remove(BEARER_TOKEN_ITEM)
  void posthog.capture('signed_out')
  // WARN(race): Before the session ends: a still-running sync loop reconnects into a 401.
  cleanCollections()
  if (token) {
    yield* requestSignOut(token)
  }
  bearerToken.set(null)
  sessionUser.set(null)
  activeWorkspaceId.set(null)
  void posthog.reset()
  yield* wipeLocalData
  yield* Effect.andThen(Engine, (engine) => engine.reset)
  sessionStore.set({ notice, status: 'signedOut' })
  queryClient.clear()
})
