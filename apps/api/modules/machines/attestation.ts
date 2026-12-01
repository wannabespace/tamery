import { NodeRedis } from '@effect/platform-node'
import { Context, Effect, Layer } from 'effect'

const ATTESTATION_TTL_S = 2 * 60

/** WARN: Keyed by origin too: a relay at another URL would get a nonce the real machine attested. */
const key = (nonce: string, origin: string) =>
  `machine-attestation:${origin}:${nonce}`

const make = Effect.gen(function* makeMachineAttestations() {
  const { client: redis } = yield* NodeRedis.NodeRedis

  return {
    /** WARN: `NX`: whoever learns a live nonce must not overwrite whom it vouches for. */
    set: (nonce: string, origin: string, userId: string) =>
      Effect.promise(() =>
        redis.set(key(nonce, origin), userId, {
          condition: 'NX',
          expiration: { type: 'EX', value: ATTESTATION_TTL_S },
        })
      ).pipe(Effect.asVoid),
    take: (nonce: string, origin: string) =>
      Effect.promise(() => redis.getDel(key(nonce, origin))),
  }
})

export class MachineAttestations extends Context.Service<
  MachineAttestations,
  Effect.Success<typeof make>
>()('machines/MachineAttestations') {
  static readonly layer = Layer.effect(this, make)
}
