import { MachineRpcs } from '@tamery/cli/src/machine/rpcs'
import { LOOPBACK_HOST, MACHINE_RPC_PATH } from '@tamery/shared/ports'
import type { RpcTree } from '@tamery/shared/rpc-client'
import { makeRpcClient } from '@tamery/shared/rpc-client'
import { Effect } from 'effect'
import { FetchHttpClient } from 'effect/http'
import type { RpcGroup } from 'effect/rpc'
import { RpcClientError } from 'effect/rpc'
import { memoize } from 'memoza'

import { MachineUnreachable } from './errors'

export type MachineRpc = RpcGroup.Rpcs<typeof MachineRpcs>

export type MachineClient<E = MachineUnreachable> = RpcTree<MachineRpc, E>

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

type Call = Effect.Effect<unknown, unknown>

export const mapCalls = <T>(node: unknown, wrap: (call: Call) => Call): T =>
  // WARN(cast): A proxy over the client's tree, so it keeps the tree's shape; the caller names the failures `wrap` adds.
  new Proxy(Function.prototype, {
    apply: (_target, _this, args: unknown[]) =>
      wrap((node as (...args: unknown[]) => Call)(...args)),
    get: (_target, key) =>
      mapCalls((node as Record<PropertyKey, unknown>)[key], wrap),
  }) as T

/** WARN(security): Never the account bearer: the machine signs in on its own, and the browser proves itself only with its pairing secret. */
export const createMachineClient = (
  url: string,
  secret: string | null
): MachineClient => {
  const loopback = isLoopbackUrl(url)
  const machineFetch = window.electron?.machine.fetch
  // WARN(cast): Not yet in the DOM typings: Local Network Access asks for loopback permission only when the request says so.
  const requestInit: RequestInit & { targetAddressSpace?: 'loopback' } = {
    credentials: 'omit',
    redirect: 'error',
    ...(loopback && { targetAddressSpace: 'loopback' }),
  }
  const client = makeRpcClient(MachineRpcs, {
    headers: () => (secret ? { Authorization: `Bearer ${secret}` } : {}),
    requestInit,
    url: `${url}${MACHINE_RPC_PATH}`,
  })
  const throughMain =
    machineFetch &&
    (async (input: Request | URL | string, init?: RequestInit) => {
      const answered = await fetchThroughMain(machineFetch, input, init)
      init?.signal?.throwIfAborted()
      return answered
    })
  return mapCalls(client, (call) =>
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
}

export const getMachineClient = memoize((url: string) =>
  createMachineClient(url, null)
)
