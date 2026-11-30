import { CLIENT_IP_HEADER } from '@tamery/shared/constants'
import { Effect, Schema } from 'effect'

import { orpc } from '~/orpc'
import { runtime } from '~/runtime'

import { SignInChallenges } from '../../../sign-in-challenge'
import { codeChallengePublisher } from './code-challenge'

export const listen = orpc
  .input(Schema.Struct({ codeChallenge: Schema.String }))
  .handler(async function* listen({ context: { headers }, input, signal }) {
    const { events, signIn } = await runtime.runPromise(
      Effect.gen(function* registerDevice() {
        const challenges = yield* SignInChallenges
        const publisher = yield* codeChallengePublisher
        const subscription = publisher.subscribe(input.codeChallenge, {
          signal,
        })
        yield* challenges.registerDevice(input.codeChallenge, {
          ipAddress: headers.get(CLIENT_IP_HEADER),
          userAgent: headers.get('User-Agent'),
        })
        return {
          events: subscription,
          signIn: yield* challenges.getSignIn(input.codeChallenge),
        }
      })
    )

    yield { ready: !!signIn }
    yield* events
  })
