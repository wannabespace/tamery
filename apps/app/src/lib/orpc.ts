import {
  createORPCClient,
  MalformedResponseError,
  ORPCError,
} from '@orpc/client'
import { RPCLink } from '@orpc/client/fetch'
import type * as proxyOrpc from '@tamery/proxy/orpc/routers'
import { querySerializer } from '@tamery/query-proxy/serializer'
import { isConnectionError } from '@tamery/shared/connections'
import { PROXY_ERROR_MESSAGE } from '@tamery/shared/constants'

import { bearerToken } from './auth'
import { proxyUrl } from './urls'

export const orpcProxy = createORPCClient(
  new RPCLink({
    fetch: (url, init) =>
      globalThis.fetch(url, {
        ...init,
        // WARN(security): The proxy refuses a cookie from any page but the web app's; the desktop's `file:` page signs in by bearer alone.
        credentials: window.electron ? 'omit' : 'include',
      }),
    headers: () => {
      const token = bearerToken.get()

      return {
        Authorization: token ? `Bearer ${token}` : undefined,
      }
    },
    interceptors: [
      async (options) => {
        try {
          return await options.next()
        } catch (error) {
          if (error instanceof ORPCError) {
            throw error
          }

          if (
            error instanceof MalformedResponseError ||
            (error instanceof Error && isConnectionError(error))
          ) {
            throw new Error(PROXY_ERROR_MESSAGE, { cause: error })
          }

          throw error
        }
      },
    ],
    origin: proxyUrl,
    serializer: querySerializer,
    url: '/rpc',
  })
) satisfies proxyOrpc.ORPCRouter
