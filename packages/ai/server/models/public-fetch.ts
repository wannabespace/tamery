import { getPublicAddress } from '@tamery/shared/net/public-host-node'
import { Effect } from 'effect'

export const PRIVATE_ENDPOINT_MESSAGE =
  "Tamery's servers can't reach this address. Use a public HTTPS address."

const publicAddress = (url: URL | null) =>
  url?.protocol === 'https:' && !url.username && !url.password
    ? Effect.tryPromise(() => getPublicAddress(url.hostname)).pipe(
        Effect.orElseSucceed(() => null)
      )
    : Effect.succeed(null)

export const isPublicEndpoint = (baseUrl: string) =>
  publicAddress(URL.parse(baseUrl)).pipe(Effect.map(Boolean))

/** WARN(security): SSRF guard for a user base URL, redirects refused: dials the address it checked, keeping the name for SNI and certs, so DNS cannot rebind. Bun only. */
export const publicFetch: typeof fetch = Object.assign(
  async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(input instanceof Request ? input.url : input)
    const address = await Effect.runPromise(publicAddress(url))
    if (!address) {
      throw new Error(PRIVATE_ENDPOINT_MESSAGE)
    }
    const pinned = new URL(url)
    pinned.hostname =
      address.family === 6 ? `[${address.address}]` : address.address
    const headers = new Headers(init?.headers)
    headers.set('host', url.host)
    return fetch(pinned, {
      ...init,
      headers,
      redirect: 'error',
      tls: { serverName: url.hostname },
    })
  },
  { preconnect: fetch.preconnect }
)
