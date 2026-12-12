import { toError } from '@tamery/shared/utils'
import { Effect } from 'effect'

import { MachineRefused } from '../errors'

/** WARN(security): Only machine RPC URLs, so no window can make main fetch anything else. */
export const machineFetch = Effect.fn(function* machineFetch(request: {
  url: string
  method: string
  headers: [string, string][]
  body: ArrayBuffer | string | null
}) {
  const url = URL.parse(request.url)
  if (
    !url ||
    url.username ||
    url.password ||
    url.protocol !== 'http:' ||
    url.hostname !== '127.0.0.1' ||
    !url.pathname.startsWith('/rpc/')
  ) {
    return yield* new MachineRefused({
      message: `Refused ${request.url}: not a machine’s URL.`,
    })
  }
  return yield* Effect.tryPromise({
    catch: toError,
    try: async () => {
      const response = await fetch(url, {
        body: request.body,
        headers: request.headers,
        method: request.method,
        redirect: 'error',
      })
      return {
        body: await response.arrayBuffer(),
        headers: [...response.headers],
        status: response.status,
        statusText: response.statusText,
      }
    },
  })
})
