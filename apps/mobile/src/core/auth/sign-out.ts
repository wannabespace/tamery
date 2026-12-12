import { Cause, Effect } from 'effect'
import { Alert } from 'react-native'

import { posthog } from '../analytics/posthog'
import { cleanCollections } from '../collections'
import { Engine } from '../engine'
import { machine } from '../machine/machine'
import { forgetPairings } from '../machine/pairings'
import { queryClient } from '../query-client'
import { runtime } from '../runtime'
import { Keychain } from '../storage/keychain'
import {
  activeWorkspaceId,
  runsOnSynced,
  sessionUser,
} from '../storage/preferences'
import { wipeLocalData } from '../storage/wipe'
import { sessionStore } from './session'
import { requestSignOut } from './session-api'
import { BEARER_TOKEN_ITEM, bearerToken } from './token'

export const signOut = (notice: string | null = null) =>
  Effect.gen(function* endSession() {
    const token = bearerToken.get()
    void posthog.capture('signed_out')
    // WARN(security): Before the token goes: revoking a pairing reaches the machine through Tamery with this session.
    yield* machine.revokeAll
    // WARN(race): Before the session ends: a still-running sync loop reconnects into a 401.
    cleanCollections()
    bearerToken.set(null)
    sessionUser.set(null)
    runsOnSynced.set(false)
    activeWorkspaceId.set(null)
    void posthog.reset()
    if (token) {
      yield* requestSignOut(token)
    }
    yield* Effect.andThen(Engine, (engine) => engine.reset)
    yield* Effect.andThen(Keychain, (keychain) =>
      keychain.remove(BEARER_TOKEN_ITEM)
    )
    yield* forgetPairings
    yield* wipeLocalData
  }).pipe(
    // WARN(race): Every exit ends signed out: the collections and the token are already gone, so anything else is a dead app.
    Effect.ensuring(
      Effect.sync(() => {
        sessionStore.set({ notice, status: 'signedOut' })
        queryClient.clear()
      })
    )
  )

export const signOutOrAlert = (notice: string | null = null) =>
  runtime.runPromise(
    signOut(notice).pipe(
      Effect.catchTag(['KeychainFailed', 'LocalDataNotErased'], (failure) =>
        Effect.sync(() =>
          Alert.alert("Couldn't finish signing out", failure.message)
        )
      ),
      Effect.catchCause((cause) =>
        Effect.sync(() => posthog.captureException(Cause.squash(cause)))
      )
    )
  )
