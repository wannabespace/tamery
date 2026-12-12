import { ApiClient } from '@tamery/api-contract/client'
import { ApiRpcs } from '@tamery/api-contract/rpcs'
import { RPC_PATH } from '@tamery/shared/net/ports'
import { rpcProtocol } from '@tamery/shared/rpc/client'
import { Effect, Layer } from 'effect'
import { FetchHttpClient, HttpClient } from 'effect/http'
import { RpcClient } from 'effect/rpc'
import Constants from 'expo-constants'
import { fetch as streamingFetch } from 'expo/fetch'

import { bearerToken } from '../auth/token'
import { updateRequired } from '../auth/update-required'
import { env } from '../env'

export const LiveApi = Layer.effect(ApiClient, RpcClient.make(ApiRpcs)).pipe(
  Layer.provide(
    rpcProtocol({
      headers: Effect.sync(() => ({
        Authorization: bearerToken.get()
          ? `Bearer ${bearerToken.get()}`
          : undefined,
      })),
      onUpdateRequired: () => updateRequired.set(true),
      // WARN(security): No cookie jar (the API refuses a bearer request with a cookie and no Origin), no redirect: it could carry the bearer elsewhere.
      requestInit: { credentials: 'omit', redirect: 'error' },
      // WARN(engine): React Native's global fetch buffers the body, so streaming rpcs (sync events, sign-in listen) need expo's fetch.
      transformClient: (client) =>
        HttpClient.transformResponse(
          client,
          Effect.provideService(
            FetchHttpClient.Fetch,
            // WARN(cast): expo's fetch is the web fetch minus the statics `typeof fetch` carries.
            streamingFetch as unknown as typeof globalThis.fetch
          )
        ),
      url: `${env.API_URL}${RPC_PATH}`,
      version: Constants.expoConfig?.version,
    })
  )
)
