import { NodeRedis } from '@effect/platform-node'
import { Context, Effect, flow, Layer, Option, Schema } from 'effect'

const TTL_S = 60 * 5

const signInKey = (codeChallenge: string) => `code-challenge:${codeChallenge}`

const deviceKey = (codeChallenge: string) =>
  `code-challenge-device:${codeChallenge}`

const SignIn = Schema.Struct({ newUser: Schema.Boolean, userId: Schema.String })

const ChallengeDevice = Schema.Struct({
  ipAddress: Schema.NullOr(Schema.String),
  userAgent: Schema.NullOr(Schema.String),
})

const decodeSignIn = flow(
  Schema.decodeUnknownOption(Schema.fromJsonString(SignIn)),
  Option.getOrNull
)

const decodeDevice = flow(
  Schema.decodeUnknownOption(Schema.fromJsonString(ChallengeDevice)),
  Option.getOrNull
)

const make = Effect.gen(function* makeSignInChallenges() {
  const { client: redis } = yield* NodeRedis.NodeRedis

  const get = (key: string) => Effect.promise(() => redis.get(key))

  return {
    claimSignIn: (codeChallenge: string) =>
      Effect.promise(() => redis.getDel(signInKey(codeChallenge))).pipe(
        Effect.map(decodeSignIn)
      ),
    getDevice: (codeChallenge: string) =>
      get(deviceKey(codeChallenge)).pipe(Effect.map(decodeDevice)),
    getSignIn: (codeChallenge: string) =>
      get(signInKey(codeChallenge)).pipe(Effect.map(decodeSignIn)),
    registerDevice: (
      codeChallenge: string,
      device: typeof ChallengeDevice.Type
    ) =>
      Effect.promise(() =>
        redis.set(deviceKey(codeChallenge), JSON.stringify(device), {
          condition: 'NX',
          expiration: { type: 'EX', value: TTL_S },
        })
      ).pipe(Effect.asVoid),
    removeDevice: (codeChallenge: string) =>
      Effect.promise(() => redis.del(deviceKey(codeChallenge))).pipe(
        Effect.asVoid
      ),
    setSignIn: (codeChallenge: string, signIn: typeof SignIn.Type) =>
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
