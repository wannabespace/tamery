import { RequestInfo } from '@tamery/api-contract/context'
import { MachinesRpcs } from '@tamery/api-contract/machines'
import { challenge } from '@tamery/shared/auth/challenge'
import { CLIENT_IP_HEADER } from '@tamery/shared/constants'
import { Forbidden } from '@tamery/shared/errors/http'
import { ChallengeMismatch } from '@tamery/shared/errors/machines'
import { makeSignature } from 'better-auth/crypto'
import { Effect } from 'effect'

import { auth, sendNewSignInEmail } from '~/auth/auth'
import { BackgroundWork } from '~/platform/background'

import { SignInChallenges } from '../sign-in-challenge'

export const exchangeSignInChallengeHandler = MachinesRpcs.toLayerHandler(
  'ExchangeSignInChallenge',
  Effect.gen(function* makeExchangeSignInChallenge() {
    const background = yield* BackgroundWork
    const challenges = yield* SignInChallenges
    return ({ codeChallenge, verifier }) =>
      Effect.gen(function* exchange() {
        if (challenge.generateCode(verifier) !== codeChallenge) {
          return yield* new ChallengeMismatch()
        }
        const { headers } = yield* RequestInfo
        // WARN(race): Uninterruptible from the claim on: a claimed sign-in that never gets its session is lost.
        return yield* Effect.gen(function* claim() {
          const signIn = yield* challenges.claimSignIn(codeChallenge)
          if (!signIn) {
            return yield* new Forbidden({
              message:
                "We couldn't authenticate you. Please try signing in again.",
            })
          }
          const context = yield* Effect.promise(() => auth.$context)
          // WARN(engine): Outside a better-auth endpoint createSession sees no request headers, and the new-sign-in email reads these.
          const session = yield* Effect.promise(() =>
            context.internalAdapter.createSession(signIn.userId, false, {
              ipAddress: headers.get(CLIENT_IP_HEADER),
              userAgent: headers.get('User-Agent'),
            })
          )
          yield* background.fork(
            Effect.promise(() =>
              sendNewSignInEmail({ ...session, newUser: signIn.newUser })
            )
          )
          yield* challenges.removeDevice(codeChallenge)
          const signature = yield* Effect.promise(() =>
            makeSignature(session.token, context.secret)
          )
          return {
            newUser: signIn.newUser,
            token: `${session.token}.${signature}`,
          }
        }).pipe(Effect.uninterruptible)
      })
  })
)
