import { log } from '@clack/prompts'
import { ApiRpcs } from '@tamery/api-contract/rpcs'
import { RPC_PATH } from '@tamery/shared/net/ports'
import { UPDATE_REQUIRED_MESSAGE } from '@tamery/shared/rpc'
import { rpcProtocol } from '@tamery/shared/rpc/client'
import { Context, Effect, Layer, Schema } from 'effect'
import type { RpcClientError } from 'effect/rpc'
import { RpcClient } from 'effect/rpc'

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
  const rpc = yield* RpcClient.make(ApiRpcs).pipe(
    Effect.provide(
      rpcProtocol({
        headers: vault.account.pipe(
          Effect.map((account) =>
            account ? authorization(account.token) : {}
          ),
          Effect.orDie
        ),
        onUpdateRequired: () => log.error(UPDATE_REQUIRED_MESSAGE),
        url: `${env.API_URL}${RPC_PATH}`,
        version: env.VERSION,
      })
    )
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
    rpc,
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
    readonly rpc: RpcClient.FromGroup<
      typeof ApiRpcs,
      RpcClientError.RpcClientError
    >
    readonly signOut: (token: string) => Effect.Effect<void>
  }
>()('cli/Api') {
  static readonly layer = Layer.effect(this, make)
}
