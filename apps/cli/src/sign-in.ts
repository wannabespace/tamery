import process from 'node:process'

import { log, spinner } from '@clack/prompts'
import { challenge } from '@tamery/shared/challenge'
import { Effect, Result, Schedule, Sink, Stream } from 'effect'

import { Analytics } from './analytics'
import { Api } from './api'
import { openBrowser } from './browser'
import { env } from './env'
import { NotSignedIn, SignedOut, SignInRejected } from './errors'
import { LocalAccount } from './local-account'
import { paint } from './paint'
import type { VaultAccount } from './vault'
import { Vault } from './vault'

const SIGN_IN_TIMEOUT_MS = 5 * 60 * 1000
const ACCOUNT_CHECK_INTERVAL = '2 seconds'

const abortedBy = (signal: AbortSignal) =>
  Effect.callback<never, unknown>((resume, interrupted) =>
    signal.addEventListener('abort', () => resume(Effect.fail(signal.reason)), {
      once: true,
      signal: interrupted,
    })
  )

const signIn = Effect.gen(function* signIn() {
  const api = yield* Api
  const analytics = yield* Analytics
  const localAccount = yield* LocalAccount
  const verifier = challenge.generateVerifier()
  const codeChallenge = challenge.generateCode(verifier)
  const url = `${env.MAIN_URL}/deep/sign-in?codeChallenge=${codeChallenge}&type=cli`

  const cancel = new AbortController()
  process.once('SIGINT', () => cancel.abort())
  const signal = AbortSignal.any([
    cancel.signal,
    AbortSignal.timeout(SIGN_IN_TIMEOUT_MS),
  ])

  // WARN(race): The confirm page refuses a challenge no device listens for, so the browser opens only once this one does.
  const listen = api.rpc.ListenSignInChallenge({ codeChallenge })
  const [, events] = yield* Stream.peel(
    listen,
    Sink.head<Stream.Success<typeof listen>>()
  ).pipe(Effect.raceFirst(abortedBy(signal)))

  yield* openBrowser(url)
  // WARN(engine): `note` hard-wraps into its box, splitting the URL so terminals open a truncated link.
  log.step(
    `Sign in to Tamery\n${paint.link(url)}\n${paint.dim('The link expires in 5 minutes.')}`
  )

  const waiting = spinner({ signal })
  waiting.start('Waiting for you to sign in')
  return yield* Effect.gen(function* waitForSignIn() {
    yield* events.pipe(
      Stream.takeUntil((event) => event.ready),
      Stream.runDrain
    )
    const { token } = yield* api.rpc.ExchangeSignInChallenge({
      codeChallenge,
      verifier,
    })
    const user = yield* api.getUser(token)
    if (!user) {
      return yield* new SignInRejected()
    }
    waiting.message(
      'Saving the session. If your system keychain asks, allow it'
    )
    const signedIn = { email: user.email, id: user.id, token }
    yield* localAccount.set(signedIn)
    yield* analytics.capture('signed_in', {})
    waiting.stop(`Signed in as ${paint.bold(user.email)}`)
    return signedIn
  }).pipe(
    Effect.raceFirst(abortedBy(signal)),
    Effect.onError(() =>
      Effect.sync(() =>
        waiting.error(
          signal.aborted ? 'Sign in cancelled or timed out' : 'Sign in failed'
        )
      )
    )
  )
}).pipe(Effect.scoped)

export const untilSignedOut = Effect.fn(function* untilSignedOut(
  account: VaultAccount
) {
  const vault = yield* Vault
  yield* vault.account.pipe(
    Effect.repeat({
      schedule: Schedule.spaced(ACCOUNT_CHECK_INTERVAL),
      until: (saved) => saved?.id !== account.id,
    })
  )
  return yield* new SignedOut({ email: account.email })
})

export const getAccount = Effect.fn(function* getAccount(canSignIn = true) {
  const api = yield* Api
  const vault = yield* Vault
  const saved = yield* vault.account
  if (saved) {
    const user = yield* Effect.result(api.getUser(saved.token))
    if (!(Result.isSuccess(user) && user.success === null)) {
      return saved
    }
  }
  if (!canSignIn) {
    return yield* new NotSignedIn()
  }
  return yield* signIn
})
