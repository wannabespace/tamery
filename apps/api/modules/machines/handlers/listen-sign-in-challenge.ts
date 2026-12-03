import { CLIENT_IP_HEADER } from '@tamery/shared/constants'
import { keepAlive } from '@tamery/shared/rpc'
import { Effect, Stream } from 'effect'

import { RequestInfo } from '~/rpc/context'

import { signInEvents } from '../publishers'
import { MachinesRpcs } from '../rpcs'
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
          return keepAlive(
            Stream.concat(Stream.make({ ready: !!signIn }), events)
          )
        })
      )
  })
)
