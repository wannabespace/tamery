import { CLIENT_IP_HEADER } from '@tamery/shared/constants'
import { Schema } from 'effect'

import { SignInChallenges } from '~/modules/machines/sign-in-challenge'
import { orpc } from '~/orpc'

import { codeChallengePublisher } from './code-challenge'

export const listen = orpc
  .input(Schema.Struct({ codeChallenge: Schema.String }))
  .effect(function* listen({ context: { headers }, input, signal }) {
    const challenges = yield* SignInChallenges
    const publisher = yield* codeChallengePublisher
    const events = publisher.subscribe(input.codeChallenge, { signal })
    yield* challenges.registerDevice(input.codeChallenge, {
      ipAddress: headers.get(CLIENT_IP_HEADER),
      userAgent: headers.get('User-Agent'),
    })
    const signIn = yield* challenges.getSignIn(input.codeChallenge)
    return (async function* listened() {
      yield { ready: !!signIn }
      yield* events
    })()
  })
