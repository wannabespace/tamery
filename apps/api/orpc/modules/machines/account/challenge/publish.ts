import { Effect, Schema } from 'effect'

import { SignInChallenges } from '~/modules/machines/sign-in-challenge'
import { authMiddleware, orpc } from '~/orpc'

import { codeChallengePublisher } from './code-challenge'

const NEW_USER_WINDOW_MS = 10 * 60 * 1000

export const publish = orpc
  .use(authMiddleware)
  .input(Schema.Struct({ codeChallenge: Schema.String }))
  .errors({
    NOT_FOUND: {
      message:
        'This sign-in request expired or was never started. Start signing in again on your device.',
    },
  })
  .effect(function* publishHandler({ context, errors, input }) {
    const challenges = yield* SignInChallenges

    // WARN(security): Only a device waiting on its own `listen` may get a session, never a challenge someone only linked to.
    if (!(yield* challenges.getDevice(input.codeChallenge))) {
      return yield* Effect.fail(errors.NOT_FOUND())
    }

    yield* challenges.setSignIn(input.codeChallenge, {
      newUser:
        Date.now() - context.user.createdAt.getTime() < NEW_USER_WINDOW_MS,
      userId: context.user.id,
    })
    const events = yield* codeChallengePublisher
    events.publish(input.codeChallenge, { ready: true })
  })
