import { NotFound } from '@tamery/shared/errors/http'
import { Effect } from 'effect'

import { CurrentSession } from '~/rpc/context'

import type { ChallengePayload } from '../../../rpcs'
import { SignInChallenges } from '../../../sign-in-challenge'
import { codeChallengePublisher } from './code-challenge'

const NEW_USER_WINDOW_MS = 10 * 60 * 1000

export const publish = Effect.fn('account.challenge.publish')(function* publish(
  input: typeof ChallengePayload.Type
) {
  const { user } = yield* CurrentSession
  const challenges = yield* SignInChallenges

  // WARN(security): Only a device waiting on its own `listen` may get a session, never a challenge someone only linked to.
  if (!(yield* challenges.getDevice(input.codeChallenge))) {
    return yield* new NotFound({
      message:
        'This sign-in request expired or was never started. Start signing in again on your device.',
    })
  }

  yield* challenges.setSignIn(input.codeChallenge, {
    newUser: Date.now() - user.createdAt.getTime() < NEW_USER_WINDOW_MS,
    userId: user.id,
  })
  const events = yield* codeChallengePublisher
  events.publish(input.codeChallenge, { ready: true })
})
