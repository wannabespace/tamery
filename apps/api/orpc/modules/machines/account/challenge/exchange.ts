import { challenge } from '@tamery/shared/challenge'
import { CLIENT_IP_HEADER } from '@tamery/shared/constants'
import { makeSignature } from 'better-auth/crypto'
import { Effect, Schema } from 'effect'

import { auth, sendNewSignInEmail } from '~/lib/auth'
import { SignInChallenges } from '~/modules/machines/sign-in-challenge'
import { orpc } from '~/orpc'
import { BackgroundWork } from '~/platform/background'

export const exchange = orpc
  .input(
    Schema.Struct({
      codeChallenge: Schema.String,
      verifier: Schema.String,
    })
  )
  .errors({
    FORBIDDEN: {
      message: "We couldn't authenticate you. Please try signing in again.",
    },
    NOT_ACCEPTABLE: {
      message: "We couldn't authenticate you. Please try signing in again.",
    },
  })
  .effect(function* exchangeHandler({ errors, input, context: { headers } }) {
    if (challenge.generateCode(input.verifier) !== input.codeChallenge) {
      return yield* Effect.fail(errors.NOT_ACCEPTABLE())
    }

    const background = yield* BackgroundWork
    const challenges = yield* SignInChallenges
    // WARN(race): Uninterruptible from the claim on: a claimed sign-in that never gets its session is lost.
    return yield* Effect.gen(function* claim() {
      const signIn = yield* challenges.claimSignIn(input.codeChallenge)
      if (!signIn) {
        return yield* Effect.fail(errors.FORBIDDEN())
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
      yield* challenges.removeDevice(input.codeChallenge)
      const signature = yield* Effect.promise(() =>
        makeSignature(session.token, context.secret)
      )
      return {
        newUser: signIn.newUser,
        token: `${session.token}.${signature}`,
      }
    }).pipe(Effect.uninterruptible)
  })
