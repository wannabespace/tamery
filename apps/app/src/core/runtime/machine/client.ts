import { ApiClient } from '@tamery/api-contract/client'
import { MachineRpcs } from '@tamery/cli/src/machine/rpcs'
import { MachineOffline, MachineRefused } from '@tamery/shared/errors/machine'
import type { MachineId } from '@tamery/shared/machine'
import { createLinkFetch, machineLink } from '@tamery/shared/machine-link'
import { LOOPBACK_HOST, RPC_PATH } from '@tamery/shared/net/ports'
import { rpcProtocol } from '@tamery/shared/rpc/client'
import { Context, Effect, Layer, pipe, RcMap, Record, Stream } from 'effect'
import { FetchHttpClient } from 'effect/http'
import type { Rpc, RpcGroup } from 'effect/rpc'
import { RpcClient, RpcClientError } from 'effect/rpc'

import { getRpcFailure } from '~/core/api/errors'

import { MachineUnreachable } from './errors'
import type { MachinePairing } from './pairing'

export type MachineRpc = RpcGroup.Rpcs<typeof MachineRpcs>

type MachineClient = RpcClient.RpcClient<MachineRpc, MachineUnreachable>

export interface MachineAddress {
  readonly url: string
  readonly secret: string | null
  readonly link: { readonly key: string; readonly machineId: MachineId } | null
}

export const toMachineAddress = (
  { linkKey, machineId, url }: MachinePairing,
  secret: string | null
): MachineAddress => ({
  link: linkKey ? { key: linkKey, machineId } : null,
  secret,
  url,
})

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

const findLinkFailure = (
  error: unknown
): MachineOffline | MachineRefused | null => {
  if (error instanceof MachineOffline || error instanceof MachineRefused) {
    return error
  }
  return error instanceof Error ? findLinkFailure(error.cause) : null
}

const makeLinkFetch = Effect.fn(function* makeLinkFetch(
  link: NonNullable<MachineAddress['link']>
) {
  const api = yield* ApiClient
  return createLinkFetch({
    machineKey: machineLink.decodeKey(link.key),
    relay: (request, signal) =>
      api.RelayMachine({ machineId: link.machineId, request }).pipe(
        Stream.interruptWhen(
          Effect.callback((resume) => {
            signal.addEventListener('abort', () => resume(Effect.void), {
              once: true,
            })
          })
        ),
        Stream.toAsyncIterable
      ),
  })
})

/** WARN(security): Never the account bearer: the machine signs in on its own, and the browser proves itself only with its pairing secret. */
const makeMachineClient = Effect.fn(function* makeMachineClient({
  link,
  secret,
  url,
}: MachineAddress) {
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
  const customFetch = link ? yield* makeLinkFetch(link) : throughMain
  const at = link ? '' : ` at ${url}`
  return yield* RpcClient.make(MachineRpcs).pipe(
    Effect.map((client) =>
      mapCalls<MachineClient>(client, (call) =>
        (customFetch
          ? Effect.provideService(call, FetchHttpClient.Fetch, customFetch)
          : call
        ).pipe(
          Effect.mapError((failure) => {
            if (!(failure instanceof RpcClientError.RpcClientError)) {
              return failure
            }
            const answered = getRpcFailure(failure) === 'answered'
            return new MachineUnreachable({
              cause: failure,
              message:
                findLinkFailure(failure.reason)?.message ??
                (answered
                  ? `The machine${at} runs another version of Tamery. Update Tamery there and here to the latest version.`
                  : `Tamery can’t reach the machine${at}. Check that \`tamery machine\` runs there${loopback ? ' and that this browser allows local network access for this site' : ''}.`),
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
})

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
