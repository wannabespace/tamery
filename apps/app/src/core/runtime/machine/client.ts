import { createORPCClient } from '@orpc/client'
import { RPCLink } from '@orpc/client/fetch'
import type { MachineRouter } from '@tamery/cli/src/machine/router'
import { querySerializer } from '@tamery/query-proxy/serializer'
import { LOOPBACK_HOST, MACHINE_RPC_PATH } from '@tamery/shared/ports'
import { Effect, Result } from 'effect'
import { memoize } from 'memoza'

export const isLoopbackUrl = (url: string) =>
  LOOPBACK_HOST.test(URL.parse(url)?.host ?? '')

/** WARN: Off this computer only `https://` without userinfo; on it only `127.0.0.1`, since `localhost` may resolve to `::1`, where any process can listen. */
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

/** WARN: The packaged desktop page is a `file:` one, whose `Origin: null` the machine refuses, so desktop calls go through main. */
const fetchThroughMain = async (
  machineFetch: NonNullable<Window['electron']>['machine']['fetch'],
  url: string,
  init: RequestInit
) => {
  const request = new Request(url, init)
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

/** WARN: Never the account bearer: the machine signs in on its own, and the browser proves itself only with its pairing secret. */
export const createMachineLink = (url: string, secret: string | null) => {
  const loopback = isLoopbackUrl(url)
  return new RPCLink({
    fetch: async (requestUrl, init) => {
      // WARN: Not yet in the DOM typings: Local Network Access asks for loopback permission only when the request says so.
      const options: RequestInit & { targetAddressSpace?: 'loopback' } = {
        ...init,
        credentials: 'omit',
        redirect: 'error',
        ...(loopback && { targetAddressSpace: 'loopback' }),
      }
      const machineFetch = window.electron?.machine.fetch
      const response = await Effect.runPromise(
        Effect.tryPromise(async () => {
          if (!machineFetch) {
            return globalThis.fetch(requestUrl, options)
          }
          const answered = await fetchThroughMain(
            machineFetch,
            requestUrl,
            init
          )
          init.signal?.throwIfAborted()
          return answered
        }).pipe(Effect.result)
      )
      if (Result.isSuccess(response)) {
        return response.success
      }
      if (init.signal?.aborted) {
        throw response.failure.cause
      }
      throw new Error(
        `Tamery can’t reach the machine at ${url}. Check that \`tamery machine\` runs there${loopback ? ' and that this browser allows local network access for this site' : ''}.`,
        { cause: response.failure.cause }
      )
    },
    headers: () => (secret ? { Authorization: `Bearer ${secret}` } : {}),
    origin: url,
    serializer: querySerializer,
    url: MACHINE_RPC_PATH,
  })
}

export const getMachineClient = memoize((url: string): MachineRouter =>
  createORPCClient(createMachineLink(url, null))
)
