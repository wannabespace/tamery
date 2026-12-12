import { MachineRpcs } from '@tamery/cli/src/machine/rpcs'
import {
  findLinkFailure,
  makeLinkFetch,
  machineLink,
} from '@tamery/shared/machine-link'
import { RPC_PATH } from '@tamery/shared/net/ports'
import { rpcProtocol } from '@tamery/shared/rpc/client'
import { Context, Effect, Layer, RcMap } from 'effect'
import { FetchHttpClient, HttpClient } from 'effect/http'
import { RpcClient, RpcClientError } from 'effect/rpc'

import { ApiClient } from '../api/api'
import { MachineUnreachable } from './errors'

export interface MachineAddress {
  readonly key: string
  readonly machineId: string
  readonly secret: string | null
}

export type MachineClient = RpcClient.FromGroup<
  typeof MachineRpcs,
  RpcClientError.RpcClientError
>

export const toAddress = (
  { key, machineId }: { key: string; machineId: string },
  secret: string | null
): MachineAddress => ({ key, machineId, secret })

/** WARN(security): Only over the link, sealed to the key the pairing pins: the relay never reads a call, and the secret is the browser's own, never the account bearer. */
const makeMachineClient = Effect.fn(function* makeMachineClient({
  key,
  machineId,
  secret,
}: MachineAddress) {
  const api = yield* ApiClient
  const linkFetch = yield* makeLinkFetch({
    machineId,
    machineKey: key,
    relay: (request) => api.RelayMachine({ machineId, request }),
  })
  return yield* RpcClient.make(MachineRpcs).pipe(
    Effect.provide(
      rpcProtocol({
        headers: Effect.succeed(
          secret ? { Authorization: `Bearer ${secret}` } : {}
        ),
        requestInit: { credentials: 'omit', redirect: 'error' },
        transformClient: (client) =>
          HttpClient.transformResponse(
            client,
            Effect.provideService(
              FetchHttpClient.Fetch,
              // WARN(cast): The link's fetch is the web fetch minus the statics `typeof fetch` carries.
              linkFetch as unknown as typeof globalThis.fetch
            )
          ),
        url: `${machineLink.origin(machineId)}${RPC_PATH}`,
      })
    )
  )
})

export class MachineClients extends Context.Service<
  MachineClients,
  RcMap.RcMap<MachineAddress, MachineClient>
>()('mobile/MachineClients') {
  static readonly layer = Layer.effect(
    this,
    RcMap.make({ idleTimeToLive: '1 minute', lookup: makeMachineClient })
  )
}

export const machineCall = <A, E, R>(
  address: MachineAddress,
  call: (client: MachineClient) => Effect.Effect<A, E, R>
) =>
  Effect.andThen(MachineClients, (clients) => RcMap.get(clients, address)).pipe(
    Effect.flatMap(call),
    Effect.scoped,
    Effect.catchIf(
      (failure) => failure instanceof RpcClientError.RpcClientError,
      (failure) =>
        Effect.fail(
          new MachineUnreachable({
            message:
              findLinkFailure(failure.reason)?.message ??
              'Tamery can’t reach the machine. Check that Tamery runs on that computer.',
          })
        )
    )
  )
