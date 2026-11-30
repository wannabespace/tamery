import { NodeRedis } from '@effect/platform-node'
import { Context, Effect, Layer } from 'effect'

const TTL_S = 60 * 5

const signInKey = (codeChallenge: string) => `code-challenge:${codeChallenge}`

const deviceKey = (codeChallenge: string) =>
  `code-challenge-device:${codeChallenge}`

interface SignIn {
  newUser: boolean
  userId: string
}

interface ChallengeDevice {
  ipAddress: string | null
  userAgent: string | null
}

const parse = <A>(value: string | null) =>
  value ? (JSON.parse(value) as A) : null

const make = Effect.gen(function* makeSignInChallenges() {
  const { client: redis } = yield* NodeRedis.NodeRedis

  const read = <A>(key: string) =>
    Effect.promise(() => redis.get(key)).pipe(Effect.map(parse<A>))

  return {
    claimSignIn: (codeChallenge: string) =>
      Effect.promise(() => redis.getDel(signInKey(codeChallenge))).pipe(
        Effect.map(parse<SignIn>)
      ),
    getDevice: (codeChallenge: string) =>
      read<ChallengeDevice>(deviceKey(codeChallenge)),
    getSignIn: (codeChallenge: string) =>
      read<SignIn>(signInKey(codeChallenge)),
    registerDevice: (codeChallenge: string, device: ChallengeDevice) =>
      Effect.promise(() =>
        redis.set(deviceKey(codeChallenge), JSON.stringify(device), {
          condition: 'NX',
          expiration: { type: 'EX', value: TTL_S },
        })
      ).pipe(Effect.asVoid),
    remove: (codeChallenge: string) =>
      Effect.promise(() =>
        redis.del([signInKey(codeChallenge), deviceKey(codeChallenge)])
      ).pipe(Effect.asVoid),
    setSignIn: (codeChallenge: string, signIn: SignIn) =>
      Effect.promise(() =>
        redis.setEx(signInKey(codeChallenge), TTL_S, JSON.stringify(signIn))
      ).pipe(Effect.asVoid),
  }
})

export class SignInChallenges extends Context.Service<
  SignInChallenges,
  Effect.Success<typeof make>
>()('machines/SignInChallenges') {
  static readonly layer = Layer.effect(this, make)
}
