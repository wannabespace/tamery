import { challenge } from '@tamery/shared/auth/challenge'
import { Effect, Sink, Stream } from 'effect'

import { posthog } from '../analytics/posthog'
import { ApiClient } from '../api/api'
import { resetCollections } from '../collections'
import { env } from '../env'
import { Keychain } from '../storage/keychain'
import { sessionUser } from '../storage/preferences'
import { SessionCheckFailed, SignInCancelled } from './errors'
import { sessionStore } from './session'
import { fetchSessionUser } from './session-api'
import { SignInBrowser } from './sign-in-browser'
import { BEARER_TOKEN_ITEM, bearerToken } from './token'

const SIGN_IN_TIMEOUT = '5 minutes'
const READY_GRACE = '3 seconds'

export const signIn = Effect.fn(function* signIn() {
  const api = yield* ApiClient
  const browser = yield* SignInBrowser
  const keychain = yield* Keychain
  const verifier = challenge.generateVerifier()
  const codeChallenge = challenge.generateCode(verifier)
  const url = `${env.MAIN_URL}/deep/sign-in?${new URLSearchParams({ codeChallenge, type: 'mobile' })}`

  void posthog.capture('sign_in_started')

  // WARN(race): The confirm page refuses a challenge no device listens for, so the browser opens only once this one does.
  const listen = api.ListenSignInChallenge({ codeChallenge })
  const [, events] = yield* Stream.peel(
    listen,
    Sink.head<Stream.Success<typeof listen>>()
  )
  const confirmed = events.pipe(
    Stream.takeUntil((event) => event.ready),
    Stream.runDrain
  )
  // WARN(race): Done can beat the ready event of an already confirmed sign-in, so the browser closing waits a moment before it counts as cancelled.
  const dismissed = browser.open(url).pipe(
    Effect.andThen(Effect.sleep(READY_GRACE)),
    Effect.andThen(() => new SignInCancelled())
  )

  yield* Effect.raceFirst(confirmed, dismissed).pipe(
    Effect.timeout(SIGN_IN_TIMEOUT),
    Effect.ensuring(browser.dismiss),
    Effect.tapError((failure) =>
      Effect.sync(() => {
        if (failure._tag === 'SignInCancelled') {
          void posthog.capture('sign_in_cancelled')
        }
      })
    )
  )

  const { token } = yield* api.ExchangeSignInChallenge({
    codeChallenge,
    verifier,
  })
  const user = yield* fetchSessionUser(token)
  if (!user) {
    return yield* new SessionCheckFailed({
      message: 'Tamery did not accept the new session.',
    })
  }
  yield* keychain.set(BEARER_TOKEN_ITEM, token)
  bearerToken.set(token)
  sessionUser.set(user)
  resetCollections()
  sessionStore.set({ status: 'signedIn', user })
  void posthog.identify(user.id, { email: user.email, name: user.name })
  void posthog.capture('signed_in')
}, Effect.scoped)
