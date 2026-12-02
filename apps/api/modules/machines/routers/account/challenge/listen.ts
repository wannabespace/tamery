import { CLIENT_IP_HEADER } from '@tamery/shared/constants'
import { keepAlive } from '@tamery/shared/rpc'
import { Effect, Stream } from 'effect'

import { RequestInfo } from '~/rpc/context'

import type { ChallengePayload } from '../../../rpcs'
import { SignInChallenges } from '../../../sign-in-challenge'
import { codeChallengePublisher } from './code-challenge'

export const listen = (input: typeof ChallengePayload.Type) =>
  Stream.unwrap(
    Effect.gen(function* subscribe() {
      const { headers } = yield* RequestInfo
      const challenges = yield* SignInChallenges
      const publisher = yield* codeChallengePublisher
      const controller = yield* Effect.acquireRelease(
        Effect.sync(() => new AbortController()),
        (aborted) => Effect.sync(() => aborted.abort())
      )
      const events = publisher.subscribe(input.codeChallenge, {
        signal: controller.signal,
      })
      yield* challenges.registerDevice(input.codeChallenge, {
        ipAddress: headers.get(CLIENT_IP_HEADER),
        userAgent: headers.get('User-Agent'),
      })
      const signIn = yield* challenges.getSignIn(input.codeChallenge)
      return keepAlive(
        Stream.concat(
          Stream.make({ ready: !!signIn }),
          Stream.fromAsyncIterable(events, (cause) => cause).pipe(Stream.orDie)
        )
      )
    })
  )
