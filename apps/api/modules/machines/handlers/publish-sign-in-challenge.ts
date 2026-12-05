import { CurrentSession } from '@tamery/api-contract/context'
import { MachinesRpcs } from '@tamery/api-contract/machines'
import { NotFound } from '@tamery/shared/errors/http'
import { Effect } from 'effect'

import { signInEvents } from '../publishers'
import { SignInChallenges } from '../sign-in-challenge'

const NEW_USER_WINDOW_MS = 10 * 60 * 1000

export const publishSignInChallengeHandler = MachinesRpcs.toLayerHandler(
  'PublishSignInChallenge',
  Effect.gen(function* makePublishSignInChallenge() {
    const challenges = yield* SignInChallenges
    const signIns = yield* signInEvents
    return ({ codeChallenge }) =>
      Effect.gen(function* publish() {
        const { user } = yield* CurrentSession
        // WARN(security): Only a device waiting on its own `listen` may get a session, never a challenge someone only linked to.
        if (!(yield* challenges.getDevice(codeChallenge))) {
          return yield* new NotFound({
            message:
              'This sign-in request expired or was never started. Start signing in again on your device.',
          })
        }
        yield* challenges.setSignIn(codeChallenge, {
          newUser: Date.now() - user.createdAt.getTime() < NEW_USER_WINDOW_MS,
          userId: user.id,
        })
        yield* signIns.publish(codeChallenge, { ready: true })
      })
  })
)
