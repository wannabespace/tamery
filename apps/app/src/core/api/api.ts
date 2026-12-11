import { ApiClient } from '@tamery/api-contract/client'
import { ApiRpcs } from '@tamery/api-contract/rpcs'
import { RPC_PATH } from '@tamery/shared/net/ports'
import { rpcProtocol } from '@tamery/shared/rpc/client'
import { Effect, Layer } from 'effect'
import { RpcClient } from 'effect/rpc'

import { handleUpdateRequired } from '~/utils/error'

import { bearerToken } from '../auth/auth'
import { apiUrl } from './urls'

export { type Api, ApiClient } from '@tamery/api-contract/client'

export const ApiLive = Layer.effect(ApiClient, RpcClient.make(ApiRpcs)).pipe(
  Layer.provide(
    rpcProtocol({
      headers: Effect.promise(async () => ({
        Authorization: bearerToken.get()
          ? `Bearer ${bearerToken.get()}`
          : undefined,
        ...(window.electron && {
          'x-desktop': 'true',
          'x-desktop-version': await window.electron.versions.app(),
        }),
      })),
      onUpdateRequired: handleUpdateRequired,
      requestInit: { credentials: 'include', redirect: 'error' },
      url: `${apiUrl}${RPC_PATH}`,
      version: import.meta.env.VITE_APP_VERSION,
    })
  )
)
