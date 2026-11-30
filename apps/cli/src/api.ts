import { createORPCClient } from '@orpc/client'
import { RPCLink } from '@orpc/client/fetch'
import type { EffectClient } from '@orpc/effect'
import { createEffectClient } from '@orpc/effect'
import type { ORPCRouter } from '@tamery/api/orpc/routers'
import { Context, Effect, Layer, Schema } from 'effect'

import { env } from './env'
import { causedBy, SessionCheckFailed } from './errors'
import { Vault } from './vault'

const authorization = (token: string) => ({ authorization: `Bearer ${token}` })

const decodeSession = Schema.decodeUnknownEffect(
  Schema.NullOr(
    Schema.Struct({
      user: Schema.Struct({ email: Schema.String, id: Schema.String }),
    })
  )
)

const make = Effect.gen(function* makeApi() {
  const vault = yield* Vault
  const client: ORPCRouter = createORPCClient(
    new RPCLink({
      headers: async () => {
        const account = await Effect.runPromise(vault.account)
        return account ? authorization(account.token) : {}
      },
      origin: env.API_URL,
      url: '/rpc',
    })
  )
  return {
    getUser: Effect.fn(function* getUser(token: string) {
      const response = yield* Effect.tryPromise({
        catch: causedBy(SessionCheckFailed),
        try: () =>
          fetch(`${env.API_URL}/auth/get-session`, {
            headers: authorization(token),
          }),
      })
      if (!response.ok) {
        return yield* new SessionCheckFailed({
          message: `Tamery answered ${response.status}.`,
        })
      }
      const body = yield* Effect.tryPromise({
        catch: causedBy(SessionCheckFailed),
        try: () => response.json(),
      })
      const session = yield* decodeSession(body).pipe(
        Effect.mapError(causedBy(SessionCheckFailed))
      )
      return session?.user ?? null
    }),
    rpc: createEffectClient(client),
    signOut: (token: string) =>
      Effect.tryPromise(() =>
        fetch(`${env.API_URL}/auth/sign-out`, {
          headers: authorization(token),
          method: 'POST',
        })
      ).pipe(Effect.ignore),
  }
})

export class Api extends Context.Service<
  Api,
  {
    readonly getUser: (
      token: string
    ) => Effect.Effect<{ email: string; id: string } | null, SessionCheckFailed>
    readonly rpc: EffectClient<ORPCRouter>
    readonly signOut: (token: string) => Effect.Effect<void>
  }
>()('cli/Api') {
  static readonly layer = Layer.effect(this, make)
}
