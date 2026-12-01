import { NodeRedis } from '@effect/platform-node'
import { tryParseJson } from '@tamery/shared/utils'
import { Context, Effect, Layer } from 'effect'
import { z } from 'zod'

const TTL_S = 60 * 5

const signInKey = (codeChallenge: string) => `code-challenge:${codeChallenge}`

const deviceKey = (codeChallenge: string) =>
  `code-challenge-device:${codeChallenge}`

const signInSchema = z.object({ newUser: z.boolean(), userId: z.string() })

type SignIn = z.infer<typeof signInSchema>

const deviceSchema = z.object({
  ipAddress: z.string().nullable(),
  userAgent: z.string().nullable(),
})

type ChallengeDevice = z.infer<typeof deviceSchema>

const parse =
  <A>(schema: z.ZodType<A>) =>
  (value: string | null) =>
    value === null ? null : (schema.safeParse(tryParseJson(value)).data ?? null)

const make = Effect.gen(function* makeSignInChallenges() {
  const { client: redis } = yield* NodeRedis.NodeRedis

  const read = <A>(key: string, schema: z.ZodType<A>) =>
    Effect.promise(() => redis.get(key)).pipe(Effect.map(parse(schema)))

  return {
    claimSignIn: (codeChallenge: string) =>
      Effect.promise(() => redis.getDel(signInKey(codeChallenge))).pipe(
        Effect.map(parse(signInSchema))
      ),
    getDevice: (codeChallenge: string) =>
      read(deviceKey(codeChallenge), deviceSchema),
    getSignIn: (codeChallenge: string) =>
      read(signInKey(codeChallenge), signInSchema),
    registerDevice: (codeChallenge: string, device: ChallengeDevice) =>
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
