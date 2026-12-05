import { MachineRpcs } from '@tamery/cli/src/machine/rpcs'
import { LOOPBACK_HOST, RPC_PATH } from '@tamery/shared/net/ports'
import { rpcProtocol } from '@tamery/shared/rpc/client'
import { Context, Effect, Layer, pipe, RcMap, Record } from 'effect'
import { FetchHttpClient } from 'effect/http'
import type { Rpc, RpcGroup } from 'effect/rpc'
import { RpcClient, RpcClientError } from 'effect/rpc'

import { MachineUnreachable } from './errors'

export type MachineRpc = RpcGroup.Rpcs<typeof MachineRpcs>

type MachineClient = RpcClient.RpcClient<MachineRpc, MachineUnreachable>

export interface MachineAddress {
  readonly url: string
  readonly secret: string | null
}

export const isLoopbackUrl = (url: string) =>
  LOOPBACK_HOST.test(URL.parse(url)?.host ?? '')

/** WARN(security): Never `localhost`, which may resolve to `::1`, where any process can listen. */
export const parseMachineUrl = (raw: string) => {
  const url = URL.parse(raw.trim())
  if (!url || url.username || url.password) {
    return null
  }
  return url.protocol === 'https:' ||
    (url.protocol === 'http:' && url.hostname === '127.0.0.1')
    ? url.origin
    : null
}

/** WARN(engine): The packaged desktop page is a `file:` one, whose `Origin: null` the machine refuses, so desktop calls go through main. */
const fetchThroughMain = async (
  machineFetch: NonNullable<Window['electron']>['machine']['fetch'],
  input: Request | URL | string,
  init?: RequestInit
) => {
  const request = new Request(input, init)
  const response = await machineFetch({
    body: request.body ? await request.arrayBuffer() : null,
    headers: [...request.headers],
    method: request.method,
    url: request.url,
  })
  return new Response(response.body.byteLength > 0 ? response.body : null, {
    headers: response.headers,
    status: response.status,
    statusText: response.statusText,
  })
}

type Call = Effect.Effect<unknown, unknown, MachineClients>

// WARN(cast): Keeps the client's shape; the caller names the failures `wrap` adds.
export const mapCalls = <T>(client: object, wrap: (call: Call) => Call): T =>
  pipe(
    client as Record<string, (...args: unknown[]) => Call>,
    Record.map(
      (call) =>
        (...args: unknown[]) =>
          wrap(call(...args))
    )
  ) as T

/** WARN(security): Never the account bearer: the machine signs in on its own, and the browser proves itself only with its pairing secret. */
const makeMachineClient = ({ secret, url }: MachineAddress) => {
  const loopback = isLoopbackUrl(url)
  const machineFetch = window.electron?.machine.fetch
  // WARN(cast): Not yet in the DOM typings: Local Network Access asks for loopback permission only when the request says so.
  const requestInit: RequestInit & { targetAddressSpace?: 'loopback' } = {
    credentials: 'omit',
    redirect: 'error',
    ...(loopback && { targetAddressSpace: 'loopback' }),
  }
  const throughMain =
    machineFetch &&
    (async (input: Request | URL | string, init?: RequestInit) => {
      const answered = await fetchThroughMain(machineFetch, input, init)
      init?.signal?.throwIfAborted()
      return answered
    })
  return RpcClient.make(MachineRpcs).pipe(
    Effect.map((client) =>
      mapCalls<MachineClient>(client, (call) =>
        (throughMain
          ? Effect.provideService(call, FetchHttpClient.Fetch, throughMain)
          : call
        ).pipe(
          Effect.mapError((failure) => {
            if (!(failure instanceof RpcClientError.RpcClientError)) {
              return failure
            }
            const answered =
              failure.reason._tag === 'HttpError' &&
              failure.reason.kind === 'StatusCodeError'
            return new MachineUnreachable({
              cause: failure,
              message: answered
                ? `The machine at ${url} runs another version of Tamery. Update Tamery there and here to the latest version.`
                : `Tamery can’t reach the machine at ${url}. Check that \`tamery machine\` runs there${loopback ? ' and that this browser allows local network access for this site' : ''}.`,
            })
          })
        )
      )
    ),
    Effect.provide(
      rpcProtocol({
        headers: Effect.succeed(
          secret ? { Authorization: `Bearer ${secret}` } : {}
        ),
        requestInit,
        url: `${url}${RPC_PATH}`,
        version: import.meta.env.VITE_APP_VERSION,
      })
    )
  )
}

export class MachineClients extends Context.Service<
  MachineClients,
  RcMap.RcMap<MachineAddress, MachineClient>
>()('app/MachineClients') {
  static readonly layer = Layer.effect(
    this,
    RcMap.make({ idleTimeToLive: '1 minute', lookup: makeMachineClient })
  )
}

export type MachineCalls<E = MachineUnreachable> = {
  readonly [Current in MachineRpc as Current['_tag']]: (
    input: Rpc.PayloadConstructor<Current>
  ) => RpcClient.RpcClient.Result<
    Current,
    E,
    false,
    false
  > extends Effect.Effect<infer A, infer F, infer R>
    ? Effect.Effect<A, F, R | MachineClients>
    : never
}

// WARN(cast): A call looked up by a runtime tag is untyped; `MachineCalls` types each one from the group.
export const machineCalls = (address: MachineAddress) =>
  Record.fromIterableWith(MachineRpcs.requests.values(), ({ _tag: tag }) => [
    tag,
    (input: unknown) =>
      Effect.andThen(MachineClients, (clients) =>
        RcMap.get(clients, address)
      ).pipe(
        Effect.flatMap((client) =>
          (
            client as unknown as Record<
              MachineRpc['_tag'],
              (input: unknown) => Call
            >
          )[tag](input)
        ),
        Effect.scoped
      ),
  ]) as unknown as MachineCalls
