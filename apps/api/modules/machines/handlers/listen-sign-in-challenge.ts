import { RequestInfo } from '@tamery/api-contract/context'
import { MachinesRpcs } from '@tamery/api-contract/machines'
import { CLIENT_IP_HEADER } from '@tamery/shared/constants'
import { Effect, Stream } from 'effect'

import { signInEvents } from '../publishers'
import { SignInChallenges } from '../sign-in-challenge'

export const listenSignInChallengeHandler = MachinesRpcs.toLayerHandler(
  'ListenSignInChallenge',
  Effect.gen(function* makeListenSignInChallenge() {
    const challenges = yield* SignInChallenges
    const signIns = yield* signInEvents
    return ({ codeChallenge }) =>
      Stream.unwrap(
        Effect.gen(function* listen() {
          const { headers } = yield* RequestInfo
          const events = signIns.subscribe(codeChallenge)
          yield* challenges.registerDevice(codeChallenge, {
            ipAddress: headers.get(CLIENT_IP_HEADER),
            userAgent: headers.get('User-Agent'),
          })
          const signIn = yield* challenges.getSignIn(codeChallenge)
          return Stream.concat(Stream.make({ ready: !!signIn }), events)
        })
      )
  })
)
